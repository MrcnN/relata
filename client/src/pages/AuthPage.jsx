import {
  Database,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  Table2,
  User,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Callout } from '../components/ui/index.js';
import { useAuthStore } from '../store/useAuthStore.js';

const INPUT_CLASS =
  'w-full rounded-xl border border-relata-border-default bg-relata-white py-2.5 pl-9 pr-3 text-sm text-relata-text-primary transition-colors focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25';

/**
 * Kullanıcı Giriş ve Kayıt ekranı (Microsoft SQL Server kimlik doğrulaması).
 */
export function AuthPage() {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const isSubmitting = useAuthStore((state) => state.isSubmitting);
  const error = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (mode === 'login') {
      await login({ email, password });
    } else {
      await register({ name, email, password });
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Sol Koyu Kapak (#0b1a33 / #3b5478 grid) */}
      <section className="relative flex flex-col justify-between overflow-hidden border-b border-relata-dark-grid bg-relata-dark-canvas px-8 py-10 text-relata-white lg:col-span-6 lg:border-b-0 lg:border-r lg:px-14 lg:py-12">
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              'linear-gradient(to right, #3b5478 1px, transparent 1px), linear-gradient(to bottom, #3b5478 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-relata-red text-relata-white shadow-md">
            <Database className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight">Relata</span>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-relata-eyebrow">
              Görsel Veritabanı Şema Tasarımcısı
            </p>
          </div>
        </div>

        <div className="relative z-10 my-8 max-w-lg space-y-5">
          <Badge variant="eyebrow">T-SQL · PostgreSQL · MySQL</Badge>
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-relata-white sm:text-4xl">
            Tablolarınızı görsel tasarlayın, temiz SQL DDL olarak dışa aktarın.
          </h1>
          <p className="text-sm leading-relaxed text-relata-white/80">
            Şemalarınız doğrudan Microsoft SQL Server veritabanında saklanır. İlişkileri
            sürükle-bırak ile çizin, gerçek zamanlı doğrulamayla hataları yakalayın.
          </p>

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="rounded-xl border border-relata-dark-grid bg-relata-navy/90 p-3.5">
              <GitBranch className="h-4 w-4 text-relata-eyebrow" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-relata-white">İnteraktif ER Tuvali</p>
              <p className="mt-1 text-[11px] text-relata-white/70">
                1:1, 1:N, N:M ilişkiler ve canlı MSSQL Gezgini entegrasyonu.
              </p>
            </div>
            <div className="rounded-xl border border-relata-dark-grid bg-relata-navy/90 p-3.5">
              <ShieldCheck className="h-4 w-4 text-relata-blue" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-relata-white">SQL Server Kalıcılık</p>
              <p className="mt-1 text-[11px] text-relata-white/70">
                Tüm projeler, sürümler ve sorgular gerçek T-SQL üzerinde çalışır.
              </p>
            </div>
          </div>

          {/* Dekoratif Mini ER Şema Kartı */}
          <div
            className="hidden rounded-2xl border border-relata-dark-grid/80 bg-relata-navy/85 p-3.5 shadow-lg backdrop-blur-sm sm:block"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex-1 overflow-hidden rounded-lg border border-relata-dark-grid bg-relata-dark-canvas/80">
                <div className="flex items-center gap-1.5 border-b border-relata-dark-grid px-2.5 py-1.5 font-mono text-[11px] font-bold text-relata-white">
                  <Table2 className="h-3 w-3 text-relata-eyebrow" />
                  <span>Musteriler</span>
                </div>
                <div className="space-y-1 px-2.5 py-2 font-mono text-[10px] text-relata-white/80">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-relata-white">
                      <KeyRound className="h-2.5 w-2.5 text-callout-warning-border" />
                      MusteriID
                    </span>
                    <span className="text-relata-white/55">INT</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>MusteriAdi</span>
                    <span className="text-relata-white/55">NVARCHAR</span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-center gap-1">
                <span className="rounded-full border border-relata-blue/50 bg-relata-blue/20 px-2 py-0.5 font-mono text-[10px] font-bold text-relata-white">
                  1:N
                </span>
                <div className="h-px w-8 bg-relata-blue" />
              </div>

              <div className="flex-1 overflow-hidden rounded-lg border border-relata-blue/60 bg-relata-dark-canvas/80">
                <div className="flex items-center gap-1.5 border-b border-relata-dark-grid px-2.5 py-1.5 font-mono text-[11px] font-bold text-relata-white">
                  <Table2 className="h-3 w-3 text-relata-blue" />
                  <span>Siparisler</span>
                </div>
                <div className="space-y-1 px-2.5 py-2 font-mono text-[10px] text-relata-white/80">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-relata-white">
                      <KeyRound className="h-2.5 w-2.5 text-callout-warning-border" />
                      SiparisID
                    </span>
                    <span className="text-relata-white/55">INT</span>
                  </div>
                  <div className="flex items-center justify-between text-relata-blue">
                    <span>MusteriID (FK)</span>
                    <span>INT</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 font-mono text-xs text-relata-white/60">
          Relata Stüdyo · Microsoft SQL Server Backend
        </p>
      </section>

      {/* Sağ Giriş / Kayıt Kartı */}
      <main className="flex items-center justify-center bg-relata-surface-canvas px-6 py-10 lg:col-span-6">
        <div className="w-full max-w-md rounded-2xl border border-relata-border-subtle bg-relata-white p-7 shadow-xl">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-relata-border-subtle bg-relata-surface-panel p-1">
            {[
              { id: 'login', label: 'Giriş Yap', Icon: LogIn },
              { id: 'register', label: 'Kayıt Ol', Icon: UserPlus },
            ].map(({ id, label, Icon }) => {
              const isActive = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMode(id);
                    clearError();
                  }}
                  className={[
                    'inline-flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
                    isActive
                      ? 'bg-relata-blue text-relata-white shadow-sm'
                      : 'text-relata-text-secondary hover:text-relata-text-primary',
                  ].join(' ')}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-5">
            <h2 className="text-lg font-bold text-relata-text-primary">
              {mode === 'login' ? 'Hesabınıza Giriş Yapın' : 'Yeni Hesap Oluşturun'}
            </h2>
            <p className="mt-1 text-xs text-relata-text-secondary">
              {mode === 'login'
                ? 'Kayıtlı SQL Server projelerinize erişmek için giriş yapın.'
                : 'Projelerinizi SQL Server veritabanında saklamak için hesap oluşturun.'}
            </p>
          </div>

          {error ? (
            <div className="mt-4">
              <Callout variant="danger" title="İşlem Başarısız">
                {error}
              </Callout>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' ? (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-relata-text-body">
                  Ad Soyad
                </label>
                <div className="relative mt-1.5">
                  <User
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-relata-text-secondary"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Adınız Soyadınız"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-relata-text-body">
                E-posta Adresi
              </label>
              <div className="relative mt-1.5">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-relata-text-secondary"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ornek@alanadi.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-relata-text-body">
                Şifre
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-relata-text-secondary"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="En az 6 karakter"
                  className={`${INPUT_CLASS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-relata-text-secondary transition-colors hover:bg-relata-surface-hover hover:text-relata-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" fullWidth disabled={isSubmitting}>
              <span>
                {isSubmitting
                  ? 'İşleniyor...'
                  : mode === 'login'
                    ? 'Giriş Yap'
                    : 'Hesap Oluştur'}
              </span>
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
