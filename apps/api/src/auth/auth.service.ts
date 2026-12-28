import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuditAction, Prisma, RoleCode } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { ChangePasswordDto, LoginDto, UpdateMyProfileDto } from './dto/auth.dto';

// Dummy bcrypt hash (cost 12) used to mitigate timing-based user enumeration
const DUMMY_PASSWORD_HASH =
  '$2a$12$C6UzMDM.H6dfI/f/IKxGhu6S9nN.7yI4p7W6J0tW1z0e2lX5E9c6a';

const AVATAR_DATA_URL_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_DATA_URL_LEN = 260_000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly rbac: RbacService,
  ) {}

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private getRefreshExpiry(refreshToken: string): Date {
    const decoded = this.jwtService.decode(refreshToken) as { exp?: number } | null;
    if (decoded && typeof decoded.exp === 'number') {
      return new Date(decoded.exp * 1000);
    }
    return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  }

  private async issueTokens(
    user: {
      id: string;
      email: string;
      fullName: string;
      avatarUrl?: string | null;
      role: RoleCode;
      employee?: {
        id: string;
        employeeCode: string;
        position?: { title: string } | null;
        department?: { name: string } | null;
      } | null;
    },
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const payload = { sub: user.id, email: user.email, role: user.role };

    const [accessToken, refreshToken, access] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      }),
      this.jwtService.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
      }),
      this.rbac.getEffectiveUserAccess(user.id, user.role),
    ]);

    const expiresAt = this.getRefreshExpiry(refreshToken);
    await db.refreshToken.create({
      data: {
        tokenHash: this.hashToken(refreshToken),
        userId: user.id,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl ?? null,
        role: user.role,
        permissions: access.permissions,
        dashboardConfig: access.dashboardConfig,
        permissionOverrides: access.permissionOverrides,
        employee: user.employee
          ? {
              id: user.employee.id,
              employeeCode: user.employee.employeeCode,
              positionTitle: user.employee.position?.title ?? null,
              departmentName: user.employee.department?.name ?? null,
            }
          : null,
      },
    };
  }

  async login(dto: LoginDto, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            position: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      await bcrypt.compare(dto.password, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.audit.record({
      action: AuditAction.USER_LOGIN,
      entityType: 'User',
      entityId: user.id,
      actorId: user.id,
      metadata: { email: user.email, role: user.role },
      ipAddress,
    });

    return this.issueTokens(user);
  }

  async refresh(refreshToken: string) {
    let payload: { sub: string };
    try {
      payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const tokenHash = this.hashToken(refreshToken);

    return this.prisma.$transaction(async (tx) => {
      const stored = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: {
          user: {
            include: {
              employee: {
                select: {
                  id: true,
                  employeeCode: true,
                  position: { select: { title: true } },
                  department: { select: { name: true } },
                },
              },
            },
          },
        },
      });

      if (!stored) {
        throw new UnauthorizedException('Refresh token has been revoked or expired');
      }

      if (stored.userId !== payload.sub) {
        throw new UnauthorizedException('Token subject mismatch');
      }

      if (stored.revokedAt) {
        // Reuse detection: revoke all remaining active tokens for this user
        await tx.refreshToken.updateMany({
          where: { userId: stored.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException('Refresh token reuse detected; please login again');
      }

      if (stored.expiresAt < new Date() || !stored.user.isActive) {
        throw new UnauthorizedException('Refresh token has been revoked or expired');
      }

      const revoked = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      if (revoked.count !== 1) {
        throw new UnauthorizedException('Refresh token has already been rotated');
      }

      return this.issueTokens(stored.user, tx);
    });
  }

  async logout(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  private sanitizeOptional(val: string | null | undefined): string | null {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed ? trimmed : null;
  }

  async getMyProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        avatarUrl: true,
        role: true,
        createdAt: true,
        employee: {
          select: {
            id: true,
            employeeCode: true,
            nickname: true,
            phone: true,
            emergencyContactName: true,
            emergencyContactPhone: true,
            employmentType: true,
            employmentStatus: true,
            hireDate: true,
            workPatternLabel: true,
            defaultShiftLabel: true,
            site: { select: { name: true } },
            department: { select: { name: true } },
            section: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
      },
    });

    if (!user) throw new NotFoundException('User profile not found');

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl ?? null,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
      employee: user.employee
        ? {
            id: user.employee.id,
            employeeCode: user.employee.employeeCode,
            nickname: user.employee.nickname,
            phone: user.employee.phone,
            emergencyContactName: user.employee.emergencyContactName,
            emergencyContactPhone: user.employee.emergencyContactPhone,
            employmentType: user.employee.employmentType,
            employmentStatus: user.employee.employmentStatus,
            hireDate: user.employee.hireDate ? user.employee.hireDate.toISOString() : null,
            workPatternLabel: user.employee.workPatternLabel,
            defaultShiftLabel: user.employee.defaultShiftLabel,
            siteName: user.employee.site?.name ?? null,
            departmentName: user.employee.department?.name ?? null,
            sectionName: user.employee.section?.name ?? null,
            positionTitle: user.employee.position?.title ?? null,
          }
        : null,
    };
  }

  async updateMyProfile(userId: string, dto: UpdateMyProfileDto, ipAddress?: string) {
    // Strictly validate avatar data URL to prevent oversized payloads or non-image XSS vectors
    let nextAvatar: string | null | undefined = undefined;
    if (dto.avatarUrl !== undefined) {
      if (dto.avatarUrl === null || dto.avatarUrl.trim() === '') {
        nextAvatar = null;
      } else {
        const trimmed = dto.avatarUrl.trim();
        if (trimmed.length > MAX_AVATAR_DATA_URL_LEN || !AVATAR_DATA_URL_RE.test(trimmed)) {
          throw new BadRequestException(
            'Format foto profil tidak valid. Gunakan gambar WebP/JPEG/PNG hasil crop (maks 200 KB).',
          );
        }
        nextAvatar = trimmed;
      }
    }

    const nextFullName =
      typeof dto.fullName === 'string' && dto.fullName.trim().length >= 2
        ? dto.fullName.trim()
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: userId },
        include: { employee: { select: { id: true } } },
      });
      if (!existing) throw new NotFoundException('User not found');

      if (nextFullName !== undefined || nextAvatar !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: {
            ...(nextFullName !== undefined ? { fullName: nextFullName } : {}),
            ...(nextAvatar !== undefined ? { avatarUrl: nextAvatar } : {}),
          },
        });
      }

      if (existing.employee?.id) {
        const empData: Prisma.EmployeeUpdateInput = {
          ...(nextFullName !== undefined ? { fullName: nextFullName } : {}),
          ...(dto.nickname !== undefined ? { nickname: this.sanitizeOptional(dto.nickname) } : {}),
          ...(dto.phone !== undefined ? { phone: this.sanitizeOptional(dto.phone) } : {}),
          ...(dto.emergencyContactName !== undefined
            ? { emergencyContactName: this.sanitizeOptional(dto.emergencyContactName) }
            : {}),
          ...(dto.emergencyContactPhone !== undefined
            ? { emergencyContactPhone: this.sanitizeOptional(dto.emergencyContactPhone) }
            : {}),
        };

        if (Object.keys(empData).length > 0) {
          await tx.employee.update({
            where: { id: existing.employee.id },
            data: empData,
          });
        }
      }
    });

    await this.audit.record({
      action: AuditAction.USER_PROFILE_UPDATED,
      entityType: 'User',
      entityId: userId,
      actorId: userId,
      metadata: {
        updatedFullName: Boolean(nextFullName),
        avatarChanged: nextAvatar !== undefined,
        avatarRemoved: nextAvatar === null,
      },
      ipAddress,
    });

    return this.getMyProfile(userId);
  }

  async changeMyPassword(userId: string, dto: ChangePasswordDto, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            position: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
      },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account is inactive or not found');
    }

    const currentValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!currentValid) {
      throw new BadRequestException('Password saat ini tidak sesuai.');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Password baru harus berbeda dari password saat ini.');
    }

    const newHash = await bcrypt.hash(dto.newPassword, 12);

    const tokens = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      });
      // Revoke all old refresh sessions, then issue a fresh pair for this session
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return this.issueTokens(user, tx);
    });

    await this.audit.record({
      action: AuditAction.USER_PASSWORD_CHANGED,
      entityType: 'User',
      entityId: userId,
      actorId: userId,
      metadata: { email: user.email },
      ipAddress,
    });

    return tokens;
  }
}
