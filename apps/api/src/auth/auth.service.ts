import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuditAction, Prisma, RoleCode } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { LoginDto } from './dto/auth.dto';

// Dummy bcrypt hash (cost 12) used to mitigate timing-based user enumeration
const DUMMY_PASSWORD_HASH =
  '$2a$12$C6UzMDM.H6dfI/f/IKxGhu6S9nN.7yI4p7W6J0tW1z0e2lX5E9c6a';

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

    const [accessToken, refreshToken, permissions] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      }),
      this.jwtService.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
      }),
      this.rbac.getPermissionsForRole(user.role),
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
        role: user.role,
        permissions,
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
}
