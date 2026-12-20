'use client';

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  Building2,
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { MyProfileDto } from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { RoleBadge } from '@/components/operational/StatusBadges';
import { AvatarCropModal } from '@/components/profile/AvatarCropModal';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { Button } from '@/components/ui/Button';
import { FieldLabel, TextInput } from '@/components/ui/FormControls';
import { ClayCard, Panel } from '@/components/ui/Surface';
import { apiFetch, setTokens } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

export default function MyProfilePage() {
  const { user, isLoading, refreshMe } = useAuth();
  const { isMobileLayout } = useDevice();
  const { t } = useI18n();
  const { runWithProgress, confirm, toast } = useFeedback();
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<MyProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Self-profile editable fields
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [phone, setPhone] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  // Avatar crop modal state
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  // Change password state (with independent show/hide toggles)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<MyProfileDto>('/auth/profile');
      setProfile(data);
      setFullName(data.fullName || '');
      setNickname(data.employee?.nickname || '');
      setPhone(data.employee?.phone || '');
      setEmergencyContactName(data.employee?.emergencyContactName || '');
      setEmergencyContactPhone(data.employee?.emergencyContactPhone || '');
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Memuat Profil', 'Failed to Load Profile'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setLoading(false);
    }
  }, [t, toast]);

  useEffect(() => {
    if (user) {
      loadProfile();
    }
  }, [user, loadProfile]);

  const handleSelectPhotoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        tone: 'warning',
        title: t('File Bukan Gambar', 'Invalid File Type'),
        description: t(
          'Pilih file gambar berformat JPG, PNG, atau WebP.',
          'Please choose a JPG, PNG, or WebP image file.',
        ),
      });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast({
        tone: 'warning',
        title: t('Ukuran Gambar Terlalu Besar', 'Image Too Large'),
        description: t('Ukuran file maksimal 10 MB sebelum crop.', 'Maximum source file size is 10 MB.'),
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyCroppedAvatar = async (croppedDataUrl: string) => {
    setSavingAvatar(true);
    try {
      const updated = await runWithProgress(
        t('Mengunggah foto profil lingkaran…', 'Uploading circular profile photo…'),
        async (setStep) => {
          setStep(55);
          return apiFetch<MyProfileDto>('/auth/profile', {
            method: 'PATCH',
            body: JSON.stringify({ avatarUrl: croppedDataUrl }),
          });
        },
      );
      setProfile(updated);
      setCropSrc(null);
      await refreshMe();
      toast({
        tone: 'success',
        title: t('Foto Profil Diperbarui', 'Profile Photo Updated'),
        description: t(
          'Foto lingkaran baru Anda sudah tampil di sidebar dan profil.',
          'Your new circular avatar is now live across the workspace.',
        ),
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menyimpan Foto', 'Failed to Save Photo'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!profile?.avatarUrl) return;
    const ok = await confirm({
      tone: 'warning',
      title: t('Hapus Foto Profil?', 'Remove Profile Photo?'),
      description: t(
        'Foto profil Anda akan dihapus dan kembali menampilkan inisial nama.',
        'Your profile photo will be removed and replaced with your initials.',
      ),
      confirmLabel: t('Ya, Hapus Foto', 'Yes, Remove Photo'),
    });
    if (!ok) return;

    setSavingAvatar(true);
    try {
      const updated = await runWithProgress(
        t('Menghapus foto profil…', 'Removing profile photo…'),
        async (setStep) => {
          setStep(60);
          return apiFetch<MyProfileDto>('/auth/profile', {
            method: 'PATCH',
            body: JSON.stringify({ avatarUrl: null }),
          });
        },
      );
      setProfile(updated);
      await refreshMe();
      toast({
        tone: 'info',
        title: t('Foto Profil Dihapus', 'Profile Photo Removed'),
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menghapus Foto', 'Failed to Remove Photo'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      toast({
        tone: 'warning',
        title: t('Nama Lengkap Terlalu Pendek', 'Full Name Too Short'),
        description: t('Minimal 2 karakter.', 'Minimum 2 characters required.'),
      });
      return;
    }

    const ok = await confirm({
      tone: 'info',
      title: t('Simpan Perubahan Profil Pribadi?', 'Save Personal Profile Changes?'),
      description: t(
        'Nama lengkap dan informasi kontak pribadi Anda akan langsung diperbarui.',
        'Your display name and personal contact details will be updated immediately.',
      ),
      details: [
        `${t('Nama Lengkap', 'Full Name')}: ${fullName.trim()}`,
        ...(profile?.employee
          ? [
              `${t('No. HP / WhatsApp', 'Phone')}: ${phone.trim() || '-'}`,
              `${t('Kontak Darurat', 'Emergency Contact')}: ${emergencyContactName.trim() || '-'}`,
            ]
          : []),
      ],
      confirmLabel: t('Ya, Simpan Profil', 'Yes, Save Profile'),
    });
    if (!ok) return;

    setSavingProfile(true);
    try {
      const updated = await runWithProgress(
        t('Menyimpan profil pribadi…', 'Saving personal profile…'),
        async (setStep) => {
          setStep(55);
          return apiFetch<MyProfileDto>('/auth/profile', {
            method: 'PATCH',
            body: JSON.stringify({
              fullName: fullName.trim(),
              ...(profile?.employee
                ? {
                    nickname: nickname.trim() || null,
                    phone: phone.trim() || null,
                    emergencyContactName: emergencyContactName.trim() || null,
                    emergencyContactPhone: emergencyContactPhone.trim() || null,
                  }
                : {}),
            }),
          });
        },
      );
      setProfile(updated);
      await refreshMe();
      toast({
        tone: 'success',
        title: t('Profil Berhasil Diperbarui', 'Profile Updated'),
        description: t('Data akun & kontak pribadi telah tersimpan.', 'Your account & contact info has been saved.'),
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menyimpan Profil', 'Failed to Save Profile'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast({
        tone: 'warning',
        title: t('Password Baru Minimal 8 Karakter', 'New Password Must Be 8+ Characters'),
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        tone: 'warning',
        title: t('Konfirmasi Password Tidak Cocok', 'Password Confirmation Mismatch'),
      });
      return;
    }

    const ok = await confirm({
      tone: 'warning',
      title: t('Ganti Password Akun?', 'Change Account Password?'),
      description: t(
        'Password Anda akan diperbarui dan sesi login pada perangkat lain akan otomatis dicabut demi keamanan.',
        'Your password will be updated and sessions on other devices will be revoked for security.',
      ),
      confirmLabel: t('Ya, Ganti Password', 'Yes, Change Password'),
    });
    if (!ok) return;

    setSavingPassword(true);
    try {
      const res = await runWithProgress(
        t('Memperbarui password keamanan…', 'Updating account password…'),
        async (setStep) => {
          setStep(55);
          return apiFetch<{ accessToken: string; refreshToken: string }>('/auth/change-password', {
            method: 'POST',
            body: JSON.stringify({ currentPassword, newPassword }),
          });
        },
      );
      if (res?.accessToken && res?.refreshToken) {
        setTokens(res.accessToken, res.refreshToken);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({
        tone: 'success',
        title: t('Password Berhasil Diperbarui', 'Password Changed Successfully'),
        description: t(
          'Perangkat ini tetap masuk dengan token baru yang aman.',
          'This device remains signed in with fresh secure tokens.',
        ),
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Mengganti Password', 'Failed to Change Password'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  if (isLoading || !user) return null;

  return (
    <AppShell breadcrumb="My Profile">
      <div className="mb-5">
        <h1
          className={`font-bold leading-tight tracking-tight text-mc-text ${
            isMobileLayout ? 'text-xl' : 'text-[28px]'
          }`}
        >
          My Profile &amp; Account Security
        </h1>
        <p className="mt-1 text-xs text-mc-text-secondary sm:text-sm">
          {t(
            'Kelola foto profil lingkaran (crop & zoom), informasi kontak pribadi, serta keamanan password akun Anda.',
            'Manage your circular profile photo (crop & zoom), personal contact information, and account password security.',
          )}
        </p>
      </div>

      {loading || !profile ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <ClayCard className="space-y-3 p-6 lg:col-span-4">
            <div className="mc-shimmer mx-auto h-24 w-24 rounded-full" />
            <div className="mc-shimmer mx-auto h-4 w-40 rounded" />
            <div className="mc-shimmer mx-auto h-3 w-28 rounded" />
          </ClayCard>
          <ClayCard className="space-y-3 p-6 lg:col-span-8">
            <div className="mc-shimmer h-5 w-48 rounded" />
            <div className="mc-shimmer h-10 w-full rounded" />
            <div className="mc-shimmer h-10 w-full rounded" />
          </ClayCard>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* LEFT COLUMN: Circular Avatar & Identity Summary */}
          <div className="space-y-4 lg:col-span-4">
            <ClayCard className="p-5 text-center">
              <div className="relative mx-auto inline-block">
                <UserAvatar
                  fullName={profile.fullName}
                  avatarUrl={profile.avatarUrl}
                  size="xl"
                  className="ring-4 ring-mc-surface"
                />
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload profile photo"
                  title={t('Upload & crop foto profil', 'Upload & crop profile photo')}
                  className="tactile-btn-primary absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full shadow-md"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleSelectPhotoFile}
                className="hidden"
              />

              <h2 className="mt-3 text-base font-bold text-mc-text">{profile.fullName}</h2>
              <div className="mt-0.5 flex items-center justify-center gap-1.5 text-xs text-mc-text-secondary">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="truncate">{profile.email}</span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                <RoleBadge role={profile.role} />
                {profile.employee?.employeeCode && (
                  <span className="rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[11px] font-bold text-mc-accent">
                    {profile.employee.employeeCode}
                  </span>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={savingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('Pilih & Crop Foto', 'Upload & Crop Photo')}</span>
                </Button>
                {profile.avatarUrl && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={savingAvatar}
                    onClick={handleRemoveAvatar}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-status-critical" aria-hidden="true" />
                    <span>{t('Hapus', 'Remove')}</span>
                  </Button>
                )}
              </div>
              <p className="mt-2 text-[11px] text-mc-text-secondary">
                {t(
                  'Mendukung JPG, PNG, WebP · Crop lingkaran & Zoom In/Out otomatis.',
                  'Supports JPG, PNG, WebP · Interactive circle crop & Zoom In/Out.',
                )}
              </p>
            </ClayCard>

            {/* Linked Organization Info (Read-Only) */}
            {profile.employee && (
              <Panel className="space-y-2.5 p-4 text-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-mc-text-secondary">
                  {t('Informasi Struktur & Penugasan', 'Organization Assignment')}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-mc-text">
                    <Briefcase className="h-3.5 w-3.5 shrink-0 text-mc-accent" />
                    <span className="text-mc-text-secondary">{t('Jabatan:', 'Position:')}</span>
                    <span className="ml-auto font-semibold">
                      {profile.employee.positionTitle || '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-mc-text">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-mc-accent" />
                    <span className="text-mc-text-secondary">{t('Departemen:', 'Department:')}</span>
                    <span className="ml-auto font-semibold">
                      {profile.employee.departmentName || '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-mc-text">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-mc-accent" />
                    <span className="text-mc-text-secondary">Site:</span>
                    <span className="ml-auto font-semibold">
                      {profile.employee.siteName || '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-mc-text">
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-mc-accent" />
                    <span className="text-mc-text-secondary">{t('Status:', 'Status:')}</span>
                    <span className="ml-auto font-mono font-semibold text-status-success">
                      {profile.employee.employmentStatus} · {profile.employee.employmentType}
                    </span>
                  </div>
                </div>
              </Panel>
            )}
          </div>

          {/* RIGHT COLUMN: Edit Personal Info + Change Password */}
          <div className="space-y-5 lg:col-span-8">
            {/* Form 1: Personal & Contact Details */}
            <Panel className="p-5">
              <div className="mb-4 flex items-center gap-2 border-b border-mc-border pb-3">
                <Phone className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-bold text-mc-text">
                    Personal &amp; Contact Information
                  </h2>
                  <p className="text-[11px] text-mc-text-secondary">
                    {t(
                      'Perbarui nama tampilan, nomor telepon, dan kontak darurat Anda.',
                      'Update your display name, phone number, and emergency contact.',
                    )}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveDetails} className="space-y-4">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="prof-fullname">
                      {t('Nama Lengkap', 'Full Name')} *
                    </FieldLabel>
                    <TextInput
                      id="prof-fullname"
                      required
                      minLength={2}
                      maxLength={100}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="prof-email">{t('Email Kerja (Tetap)', 'Work Email (Fixed)')}</FieldLabel>
                    <TextInput
                      id="prof-email"
                      value={profile.email}
                      disabled
                      className="opacity-70"
                    />
                  </div>

                  {profile.employee && (
                    <>
                      <div>
                        <FieldLabel htmlFor="prof-nickname">
                          {t('Nama Panggilan', 'Nickname')}
                        </FieldLabel>
                        <TextInput
                          id="prof-nickname"
                          maxLength={60}
                          value={nickname}
                          onChange={(e) => setNickname(e.target.value)}
                          placeholder={t('Opsional', 'Optional')}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="prof-phone">
                          {t('No. HP / WhatsApp', 'Phone / WhatsApp')}
                        </FieldLabel>
                        <TextInput
                          id="prof-phone"
                          maxLength={40}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="08xx-xxxx-xxxx"
                          className="font-mono"
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="prof-ec-name">
                          {t('Nama Kontak Darurat', 'Emergency Contact Name')}
                        </FieldLabel>
                        <TextInput
                          id="prof-ec-name"
                          maxLength={100}
                          value={emergencyContactName}
                          onChange={(e) => setEmergencyContactName(e.target.value)}
                          placeholder={t('Keluarga / Kerabat terdekat', 'Next of kin / family')}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="prof-ec-phone">
                          {t('No. Telp Kontak Darurat', 'Emergency Contact Phone')}
                        </FieldLabel>
                        <TextInput
                          id="prof-ec-phone"
                          maxLength={40}
                          value={emergencyContactPhone}
                          onChange={(e) => setEmergencyContactPhone(e.target.value)}
                          placeholder="08xx-xxxx-xxxx"
                          className="font-mono"
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="flex justify-end border-t border-mc-border pt-3">
                  <Button type="submit" variant="primary" size="sm" disabled={savingProfile}>
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('Simpan Perubahan Profil', 'Save Profile Changes')}</span>
                  </Button>
                </div>
              </form>
            </Panel>

            {/* Form 2: Change Password */}
            <Panel className="p-5">
              <div className="mb-4 flex items-center gap-2 border-b border-mc-border pb-3">
                <KeyRound className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-bold text-mc-text">
                    Change Password
                  </h2>
                  <p className="text-[11px] text-mc-text-secondary">
                    {t(
                      'Gunakan minimal 8 karakter kombinasi huruf & angka. Sesi di perangkat lain akan otomatis keluar.',
                      'Use at least 8 characters. Other active device sessions will be revoked automatically.',
                    )}
                  </p>
                </div>
              </div>

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div>
                    <FieldLabel htmlFor="pw-current">
                      {t('Password Saat Ini', 'Current Password')} *
                    </FieldLabel>
                    <div className="relative">
                      <TextInput
                        id="pw-current"
                        type={showCurrentPw ? 'text' : 'password'}
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        autoComplete="current-password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((v) => !v)}
                        aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-ctrl p-1 text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text"
                      >
                        {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <FieldLabel htmlFor="pw-new">
                      {t('Password Baru (min. 8)', 'New Password (8+ chars)')} *
                    </FieldLabel>
                    <div className="relative">
                      <TextInput
                        id="pw-new"
                        type={showNewPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-ctrl p-1 text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text"
                      >
                        {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <FieldLabel htmlFor="pw-confirm">
                      {t('Konfirmasi Password Baru', 'Confirm New Password')} *
                    </FieldLabel>
                    <div className="relative">
                      <TextInput
                        id="pw-confirm"
                        type={showConfirmPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPw((v) => !v)}
                        aria-label={showConfirmPw ? 'Hide confirmation password' : 'Show confirmation password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-ctrl p-1 text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text"
                      >
                        {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {confirmPassword && newPassword !== confirmPassword && (
                  <div className="text-xs font-medium text-status-critical">
                    {t('Konfirmasi password belum sama dengan password baru.', 'Confirmation does not match new password.')}
                  </div>
                )}

                <div className="flex justify-end border-t border-mc-border pt-3">
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={
                      savingPassword ||
                      !currentPassword ||
                      newPassword.length < 8 ||
                      newPassword !== confirmPassword
                    }
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                    <span>{t('Perbarui Password', 'Update Password')}</span>
                  </Button>
                </div>
              </form>
            </Panel>
          </div>
        </div>
      )}

      {/* Interactive Circle Crop & Zoom Modal */}
      <AvatarCropModal
        open={Boolean(cropSrc)}
        imageSrc={cropSrc}
        busy={savingAvatar}
        onClose={() => setCropSrc(null)}
        onApply={handleApplyCroppedAvatar}
      />
    </AppShell>
  );
}
