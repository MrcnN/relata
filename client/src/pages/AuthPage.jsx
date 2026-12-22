import { Database, GitBranch, LogIn, ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Callout } from '../components/ui/index.js';
import { useAuthStore } from '../store/useAuthStore.js';

const INPUT_CLASS =
  'mt-1.5 w-full rounded-lg border border-relata-border-default bg-relata-white px-3 py-2 text-sm text-relata-text-primary transition-colors focus:border-relata-blue focus:outline-none focus:ring-2 focus:ring-relata-blue/25';

/**
 * Giriş / Kayıt sayfası ve tek tıkla Microsoft SQL Server tabanlı Demo Hesabı girişi.
 */
export function AuthPage() {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const loginDemo = useAuthStore((state) => state.loginDemo);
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
          className="pointer-events-none absolute inset-0 opacity-50"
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

        <div className="relative z-10 my-10 max-w-lg space-y-5">
          <Badge variant="eyebrow">T-SQL · PostgreSQL · MySQL</Badge>
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-relata-white sm:text-4xl">
            Tablolarınızı görsel tasarlayın, temiz SQL DDL olarak dışa aktarın.
          </h1>
          <p className="text-sm leading-relaxed text-relata-white/80">
            Şemalarınız doğrudan Microsoft SQL Server veritabanında saklanır. İlişkileri sürükle-bırak
            ile çizin, gerçek zamanlı doğrulamayla hataları yakalayın.
          </p>

          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            <div className="rounded-xl border border-relata-dark-grid bg-relata-navy/90 p-3.5">
              <GitBranch className="h-4 w-4 text-relata-eyebrow" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-relata-white">İnteraktif ER Tuvali</p>
              <p className="mt-1 text-[11px] text-relata-white/70">
                1:1, 1:N, N:M ilişkiler ve tek tıkla ara tablo üretimi.
              </p>
            </div>
            <div className="rounded-xl border border-relata-dark-grid bg-relata-navy/90 p-3.5">
              <ShieldCheck className="h-4 w-4 text-relata-blue" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-relata-white">SQL Server Kalıcılık</p>
              <p className="mt-1 text-[11px] text-relata-white/70">
                Tüm projeler gerçek T-SQL veritabanında güvenle saklanır.
              </p>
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
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-relata-border-subtle bg-relata-surface-panel p-1">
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
                    'inline-flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relata-blue',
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
                ? 'Kayıtlı projelerinize erişin veya tek tıkla demo veritabanını inceleyin.'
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
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Erdi Mercan"
                  className={INPUT_CLASS}
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-relata-text-body">
                E-posta Adresi
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@relata.dev"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-relata-text-body">
                Şifre
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="En az 6 karakter"
                className={INPUT_CLASS}
              />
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

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-relata-border-subtle" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-relata-text-secondary">
              veya
            </span>
            <div className="h-px flex-1 bg-relata-border-subtle" />
          </div>

          <Button
            type="button"
            variant="secondary"
            size="lg"
            fullWidth
            disabled={isSubmitting}
            onClick={loginDemo}
          >
            <Sparkles className="h-4 w-4 text-relata-blue" aria-hidden="true" />
            <span>Demo Hesabı ile Devam Et</span>
          </Button>

          <p className="mt-3 text-center text-[11px] text-relata-text-secondary">
            Demo hesabı ve örnek projeler gerçek Microsoft SQL Server veritabanından yüklenir.
          </p>
        </div>
      </main>
    </div>
  );
}
