import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  query,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileBadge2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Clock,
  Smartphone,
  Monitor,
} from 'lucide-react';
import { db } from '../firebase';
import type { MemberProfile } from '../types';
import { Avatar } from './Avatar';
import {
  extractTransparentSeal,
  generateSinglePageCertificatePng,
  VERIFIED_SEAL_SRC,
  type VerificationProfileData,
} from './VerificationCertificateView';

interface PrivateRecord {
  uid?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  telegramUsername?: string;
  agreementAccepted?: boolean;
  onboardingCompleted?: boolean;
  onboardingCompletedAt?: Timestamp | null;
  rulesAgreementAccepted?: boolean;
  rulesAgreementCompletedAt?: Timestamp | null;
  signatureData?: string;
  verificationCompleted?: boolean;
  verificationCompletedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface CertificateUserRow {
  uid: string;
  displayName: string;
  handle: string;
  photoURL: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  telegramUsername: string;
  signatureData: string;
  rulesAgreementAccepted: boolean;
  rulesAgreementCompletedAt: Timestamp | null;
  verificationCompleted: boolean;
  verificationCompletedAt: Timestamp | null;
  onboardingCompletedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

interface AdminCertificatesViewProps {
  isAdmin: boolean;
  onBack: () => void;
}

type FilterMode = 'all' | 'verified' | 'pending';

function formatIssuedDate(ts: Timestamp | null | undefined): string {
  try {
    const date = ts ? ts.toDate() : new Date();
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
}

function formatDateTime(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Not recorded';
  try {
    return ts.toDate().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Not recorded';
  }
}

function toVerificationData(row: CertificateUserRow): VerificationProfileData {
  const parts = row.displayName.trim().split(/\s+/);
  return {
    firstName: row.firstName || parts[0] || row.displayName || '—',
    lastName: row.lastName || parts.slice(1).join(' ') || '',
    email: row.email || '—',
    telegramUsername: row.telegramUsername || '—',
    signatureData: row.signatureData || '',
  };
}

export function AdminCertificatesView({ isAdmin, onBack }: AdminCertificatesViewProps) {
  const [rows, setRows] = useState<CertificateUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [selectedUser, setSelectedUser] = useState<CertificateUserRow | null>(null);
  const [certPreviewUrl, setCertPreviewUrl] = useState<string>('');
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [downloadingVariant, setDownloadingVariant] = useState<'desktop' | 'mobile' | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setErrorText(null);

    const loadCertificates = async () => {
      try {
        const membersMap = new Map<string, MemberProfile>();
        try {
          const membersSnap = await getDocs(
            query(
              collection(db, 'members'),
              where('visibility', '==', 'community'),
              limit(200),
            ),
          );
          membersSnap.docs.forEach((d) => {
            const data = d.data() as MemberProfile;
            membersMap.set(d.id, { ...data, uid: data.uid || d.id });
          });
        } catch (mErr) {
          const mCode = (mErr as { code?: string })?.code;
          if (mCode === 'permission-denied' && active) {
            setErrorText(
              'Could not load member list due to Firestore permissions. Please publish the latest firestore.rules in Firebase Console.',
            );
          } else {
            console.error('Could not load members for certificates', mErr);
          }
        }

        const privateMap = new Map<string, PrivateRecord>();
        try {
          const privateSnap = await getDocs(query(collection(db, 'userPrivate'), limit(200)));
          privateSnap.docs.forEach((d) => {
            privateMap.set(d.id, d.data() as PrivateRecord);
          });
        } catch (pErr) {
          const pCode = (pErr as { code?: string })?.code;
          if (pCode === 'permission-denied' && active) {
            setErrorText(
              'Private certificate details require the latest firestore.rules to be published in Firebase Console.',
            );
          } else {
            console.error('Could not load userPrivate for certificates', pErr);
          }
        }

        const allIds = new Set<string>([...membersMap.keys(), ...privateMap.keys()]);
        const combined: CertificateUserRow[] = [];

        allIds.forEach((uid) => {
          const member = membersMap.get(uid);
          const priv = privateMap.get(uid);
          const fullNameFromPriv = [priv?.firstName, priv?.lastName]
            .filter(Boolean)
            .join(' ')
            .trim();

          combined.push({
            uid,
            displayName: fullNameFromPriv || member?.displayName || priv?.email || 'Member',
            handle: member?.handle || '',
            photoURL: member?.photoURL || '',
            email: priv?.email || '',
            firstName: priv?.firstName || '',
            lastName: priv?.lastName || '',
            phoneNumber: priv?.phoneNumber || '',
            telegramUsername: priv?.telegramUsername || '',
            signatureData: priv?.signatureData || '',
            rulesAgreementAccepted: Boolean(priv?.rulesAgreementAccepted),
            rulesAgreementCompletedAt: priv?.rulesAgreementCompletedAt ?? null,
            verificationCompleted: Boolean(priv?.verificationCompleted),
            verificationCompletedAt: priv?.verificationCompletedAt ?? null,
            onboardingCompletedAt: priv?.onboardingCompletedAt ?? null,
            updatedAt: priv?.updatedAt ?? member?.updatedAt ?? null,
          });
        });

        combined.sort((a, b) => {
          if (a.verificationCompleted !== b.verificationCompleted) {
            return a.verificationCompleted ? -1 : 1;
          }
          const aTime = (a.verificationCompletedAt || a.updatedAt)?.toMillis?.() ?? 0;
          const bTime = (b.verificationCompletedAt || b.updatedAt)?.toMillis?.() ?? 0;
          if (aTime !== bTime) return bTime - aTime;
          return a.displayName.localeCompare(b.displayName);
        });

        if (active) {
          setRows(combined);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadCertificates();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  // Generate exact 1:1 certificate PNG preview when a user is selected
  useEffect(() => {
    if (!selectedUser) {
      setCertPreviewUrl('');
      return;
    }

    let active = true;
    setGeneratingPreview(true);
    setCertPreviewUrl('');

    const buildPreview = async () => {
      try {
        const sealUrl = await extractTransparentSeal(VERIFIED_SEAL_SRC);
        const issuedLabel = formatIssuedDate(
          selectedUser.verificationCompletedAt || selectedUser.updatedAt,
        );
        const pngUrl = await generateSinglePageCertificatePng(
          toVerificationData(selectedUser),
          sealUrl,
          issuedLabel,
          false,
        );
        if (active && pngUrl) {
          setCertPreviewUrl(pngUrl);
        }
      } catch (err) {
        console.error('Could not generate certificate preview', err);
      } finally {
        if (active) setGeneratingPreview(false);
      }
    };

    void buildPreview();
    return () => {
      active = false;
    };
  }, [selectedUser]);

  const verifiedCount = useMemo(
    () => rows.filter((r) => r.verificationCompleted).length,
    [rows],
  );
  const pendingCount = rows.length - verifiedCount;

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterMode === 'verified' && !r.verificationCompleted) return false;
      if (filterMode === 'pending' && r.verificationCompleted) return false;
      if (!q) return true;
      return (
        r.displayName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.telegramUsername.toLowerCase().includes(q) ||
        r.phoneNumber.toLowerCase().includes(q) ||
        r.handle.toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, filterMode]);

  const handleDownload = async (variant: 'desktop' | 'mobile') => {
    if (!selectedUser || downloadingVariant) return;
    setDownloadingVariant(variant);
    try {
      const sealUrl = await extractTransparentSeal(VERIFIED_SEAL_SRC);
      const issuedLabel = formatIssuedDate(
        selectedUser.verificationCompletedAt || selectedUser.updatedAt,
      );
      const pngUrl = await generateSinglePageCertificatePng(
        toVerificationData(selectedUser),
        sealUrl,
        issuedLabel,
        variant === 'mobile',
      );
      if (!pngUrl) return;
      const link = document.createElement('a');
      link.href = pngUrl;
      const safeName = (selectedUser.firstName || selectedUser.displayName || 'Admin').replace(
        /[^a-zA-Z0-9_-]/g,
        '',
      );
      const label = variant === 'mobile' ? 'Mobile' : 'Desktop';
      link.download = `qxInfo-Administrator-Certificate-${safeName}-${label}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloadingVariant(null);
    }
  };

  const handleCopy = async (label: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => {
        setCopiedField((curr) => (curr === label ? null : curr));
      }, 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#0C0E12] text-[#F1F3F5] flex flex-col items-center justify-center p-6 text-center gap-4">
        <ShieldAlert className="w-10 h-10 text-amber-400" />
        <p className="text-sm text-[#9AA4B2]">Administrator access is required to view certificates.</p>
        <button
          type="button"
          onClick={onBack}
          className="h-10 px-5 rounded-xl bg-[#1C1F26] hover:bg-[#252A34] text-sm font-medium text-white cursor-pointer"
        >
          Go Back
        </button>
      </div>
    );
  }

  // ── Detail View: Selected User Certificate ──
  if (selectedUser) {
    const details = [
      { key: 'firstName', label: 'First Name', value: selectedUser.firstName || '—', copyable: false },
      { key: 'lastName', label: 'Last Name', value: selectedUser.lastName || '—', copyable: false },
      { key: 'email', label: 'Gmail Address', value: selectedUser.email || '—', copyable: Boolean(selectedUser.email) },
      {
        key: 'telegram',
        label: 'Telegram Username',
        value: selectedUser.telegramUsername || '—',
        copyable: Boolean(selectedUser.telegramUsername),
      },
      {
        key: 'phone',
        label: 'Phone Number',
        value: selectedUser.phoneNumber || '—',
        copyable: Boolean(selectedUser.phoneNumber),
      },
      {
        key: 'handle',
        label: 'Account Handle',
        value: selectedUser.handle ? `@${selectedUser.handle}` : '—',
        copyable: false,
      },
      {
        key: 'verifiedAt',
        label: 'Verification Completed',
        value: selectedUser.verificationCompleted
          ? formatDateTime(selectedUser.verificationCompletedAt || selectedUser.updatedAt)
          : 'Not completed yet',
        copyable: false,
      },
      {
        key: 'agreementAt',
        label: 'Rules Agreement Accepted',
        value: selectedUser.rulesAgreementAccepted
          ? formatDateTime(selectedUser.rulesAgreementCompletedAt || selectedUser.updatedAt)
          : 'Not recorded',
        copyable: false,
      },
    ];

    return (
      <div className="min-h-[100dvh] w-full bg-[#0C0E12] text-[#F1F3F5] flex flex-col">
        <header className="sticky top-0 z-20 bg-[#0C0E12]/95 backdrop-blur border-b border-white/[0.08]">
          <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              className="h-9 pl-2 pr-3 rounded-full bg-[#161A22] hover:bg-[#1E232E] border border-white/[0.08] inline-flex items-center gap-1 text-xs font-medium text-[#E5E9F0] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>All Users</span>
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p className="text-sm font-semibold text-white truncate">{selectedUser.displayName}</p>
            </div>

            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 shrink-0 ${
                selectedUser.verificationCompleted
                  ? 'bg-[#34C759]/15 text-[#4CD96E]'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {selectedUser.verificationCompleted ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  Pending
                </>
              )}
            </span>
          </div>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-5 pb-12 space-y-5">
          {/* Exact 1:1 Certificate Image Preview */}
          <section className="rounded-2xl bg-[#14171E] border border-white/[0.08] p-3.5 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Verified Certificate Image</h2>
                <p className="text-xs text-[#8E98A8] mt-0.5">
                  Exact certificate record with locked details, seal, and handwritten signature.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownload('desktop')}
                  disabled={downloadingVariant !== null}
                  className="h-9 px-3.5 rounded-xl bg-[#0A84FF] hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>{downloadingVariant === 'desktop' ? 'Saving...' : 'Download PNG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload('mobile')}
                  disabled={downloadingVariant !== null}
                  className="h-9 px-3 rounded-xl bg-[#1E232E] hover:bg-[#272D3B] border border-white/10 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {downloadingVariant === 'mobile' ? 'Saving...' : 'Mobile Copy'}
                  </span>
                  <Download className="w-3.5 h-3.5 sm:hidden" />
                </button>
              </div>
            </div>

            <div className="w-full rounded-xl overflow-hidden bg-white border border-white/10 flex items-center justify-center min-h-[220px]">
              {generatingPreview ? (
                <p className="text-xs font-medium text-slate-500 py-16">
                  Generating certificate preview...
                </p>
              ) : certPreviewUrl ? (
                <img
                  src={certPreviewUrl}
                  alt={`Certificate for ${selectedUser.displayName}`}
                  className="w-full h-auto block"
                />
              ) : (
                <p className="text-xs text-slate-500 py-16">
                  Certificate preview unavailable for this record.
                </p>
              )}
            </div>
          </section>

          {/* Stored User Verification Details */}
          <section className="rounded-2xl bg-[#14171E] border border-white/[0.08] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.07]">
              <h2 className="text-sm font-semibold text-white">Saved Verification Details</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 border-b border-white/[0.07] divide-white/[0.07]">
              {details.map((item) => (
                <div
                  key={item.key}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-2 sm:border-b border-white/[0.07]"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#8E98A8]">{item.label}</p>
                    <p className="text-sm font-medium text-white truncate mt-0.5">{item.value}</p>
                  </div>
                  {item.copyable && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.key, item.value)}
                      aria-label={`Copy ${item.label}`}
                      className="w-8 h-8 rounded-lg hover:bg-white/10 text-[#8E98A8] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {copiedField === item.key ? (
                        <Check className="w-4 h-4 text-[#34C759]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Raw Signature Image */}
            <div className="px-4 sm:px-5 py-4 space-y-2">
              <p className="text-xs font-medium text-[#8E98A8]">Saved Digital Signature</p>
              {selectedUser.signatureData ? (
                <div className="rounded-xl bg-white p-3 max-w-sm border border-white/10 flex items-center justify-center h-28">
                  <img
                    src={selectedUser.signatureData}
                    alt={`Signature of ${selectedUser.displayName}`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              ) : (
                <p className="text-xs text-[#6B7280] italic">No signature submitted yet.</p>
              )}
            </div>
          </section>
        </main>
      </div>
    );
  }

  // ── List View: All Logged-in Users & Verification Status ──
  return (
    <div className="min-h-[100dvh] w-full bg-[#0C0E12] text-[#F1F3F5] flex flex-col">
      <header className="sticky top-0 z-20 bg-[#0C0E12]/95 backdrop-blur border-b border-white/[0.08]">
        <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-9 h-9 rounded-full bg-[#161A22] hover:bg-[#1E232E] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-lg font-semibold text-white truncate leading-tight">
              Verified Certificates
            </h1>
            <p className="text-[11px] text-[#8E98A8] tabular-nums">
              {verifiedCount} verified · {rows.length} total users
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#5E5CE6]/15 text-[#8E8CFF] flex items-center justify-center shrink-0">
            <FileBadge2 className="w-5 h-5" />
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-4 pb-10 space-y-4">
        {/* Search */}
        <div className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-[#14171E] border border-white/[0.08]">
          <Search className="w-4 h-4 text-[#8E98A8] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, Gmail, Telegram, or phone..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-[#636B78] focus:outline-none"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'all', label: `All (${rows.length})` },
              { id: 'verified', label: `Verified (${verifiedCount})` },
              { id: 'pending', label: `Pending (${pendingCount})` },
            ] as const
          ).map((tab) => {
            const active = filterMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0A84FF] text-white'
                    : 'bg-[#14171E] text-[#9AA4B2] hover:text-white border border-white/[0.08]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {errorText && (
          <p
            role="alert"
            className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2.5 leading-relaxed"
          >
            {errorText}
          </p>
        )}

        {/* Users List */}
        <div className="rounded-2xl bg-[#14171E] border border-white/[0.08] overflow-hidden divide-y divide-white/[0.07]">
          {loading ? (
            <p className="text-xs text-[#8E98A8] text-center py-12">Loading user certificates...</p>
          ) : filteredRows.length === 0 ? (
            <p className="text-xs text-[#8E98A8] text-center py-12">No users found.</p>
          ) : (
            filteredRows.map((row) => (
              <button
                key={row.uid}
                type="button"
                onClick={() => setSelectedUser(row)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#1B1F28] active:bg-[#212632] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <Avatar name={row.displayName} photoURL={row.photoURL} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-white truncate">{row.displayName}</p>
                      {row.verificationCompleted && (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#34C759] shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-[#8E98A8] truncate">
                      {row.email || (row.handle ? `@${row.handle}` : 'Member')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      row.verificationCompleted
                        ? 'bg-[#34C759]/15 text-[#4CD96E]'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {row.verificationCompleted ? 'Verified' : 'Pending'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#6B7280]" />
                </div>
              </button>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
