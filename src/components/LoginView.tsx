import React, { useEffect, useState } from 'react';
import type { BotMetaInfo } from '../data/botData';
import { isValidPhoneInput } from '../engine/gameRules';
import {
  lookupBotAccount,
  registerBotAccount,
  requestBotOtp,
  verifyBotOtp,
  type LookupAccountResult,
} from '../services/botApi';
import { AstralBrandMark, GoldIcon } from './Icons';

interface LoginViewProps {
  botApiUrl: string;
  meta?: BotMetaInfo;
  initialNeedsRegistration?: boolean;
  onAuthComplete: () => Promise<void>;
  onCancel?: () => void;
  onToast: (msg: string) => void;
}

type AuthMode = 'login' | 'signup';
type LoginStep = 1 | 2 | 3;
type SignupStep = 1 | 2 | 3;

export function LoginView({
  botApiUrl,
  meta,
  initialNeedsRegistration = false,
  onAuthComplete,
  onCancel,
  onToast,
}: LoginViewProps) {
  const [mode, setMode] = useState<AuthMode>(initialNeedsRegistration ? 'signup' : 'login');
  const [loginStep, setLoginStep] = useState<LoginStep>(1);
  const [signupStep, setSignupStep] = useState<SignupStep>(initialNeedsRegistration ? 3 : 1);

  const [usernameInput, setUsernameInput] = useState('');
  const [foundAccount, setFoundAccount] = useState<LookupAccountResult | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [otpDigits, setOtpDigits] = useState('');
  const [sentNotice, setSentNotice] = useState('');

  const [regName, setRegName] = useState('');
  const [regClassId, setRegClassId] = useState('');
  const [regRaceId, setRegRaceId] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (meta?.classes?.length && !regClassId) {
      setRegClassId(meta.classes[0].id);
    }
    if (meta?.races?.length && !regRaceId) {
      setRegRaceId(meta.races[0].id);
    }
  }, [meta, regClassId, regRaceId]);

  const selectedClass = meta?.classes.find((c) => c.id === regClassId);
  const selectedRace = meta?.races.find((r) => r.id === regRaceId);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setOtpDigits('');
    if (next === 'login') setLoginStep(1);
    else setSignupStep(1);
  };

  /* ── Sign In Step 1: Lookup by username or character name ─────────────── */
  const handleFindAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const typed = usernameInput.trim().replace(/^@/, '');
    setErrorMsg(null);
    if (typed.length < 2) {
      setErrorMsg('Enter your username or character name.');
      return;
    }
    try {
      setBusy(true);
      const found = await lookupBotAccount(botApiUrl, typed);
      setFoundAccount(found);
      setLoginStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not find that account.');
    } finally {
      setBusy(false);
    }
  };

  /* ── Sign In Step 2 / Sign Up Step 1: Send 6-digit OTP to WhatsApp ────── */
  const handleRequestOtp = async (targetMode: AuthMode) => {
    setErrorMsg(null);
    if (targetMode === 'login') {
      if (!foundAccount?.handle) {
        setLoginStep(1);
        setErrorMsg('Search for your username again.');
        return;
      }
    } else if (!isValidPhoneInput(phoneInput)) {
      setErrorMsg('Enter a valid WhatsApp phone number including country code.');
      return;
    }

    try {
      setBusy(true);
      const out = await requestBotOtp(
        botApiUrl,
        targetMode === 'login'
          ? { handle: foundAccount!.handle }
          : { phone: phoneInput.trim() }
      );
      const masked = out.maskedPhone ?? foundAccount?.maskedPhone ?? null;
      setSentNotice(
        masked
          ? `A 6-digit code was sent to ${masked} on WhatsApp.`
          : 'A 6-digit code was sent to your linked WhatsApp DM.'
      );
      setOtpDigits('');
      onToast(out.message ?? 'Verification code sent to your WhatsApp DM.');
      if (targetMode === 'login') setLoginStep(3);
      else setSignupStep(2);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send verification code.';
      setErrorMsg(msg);
      if (/expired|handle/i.test(msg) && targetMode === 'login') {
        setLoginStep(1);
      }
    } finally {
      setBusy(false);
    }
  };

  /* ── Sign In Step 3 / Sign Up Step 2: Verify 6-digit OTP ──────────────── */
  const handleVerifyOtp = async (e: React.FormEvent, targetMode: AuthMode) => {
    e.preventDefault();
    const code = otpDigits.replace(/\D/g, '').slice(0, 6);
    setErrorMsg(null);
    if (code.length !== 6) {
      setErrorMsg('Enter all 6 digits from your WhatsApp DM.');
      return;
    }
    try {
      setBusy(true);
      const out = await verifyBotOtp(
        botApiUrl,
        targetMode === 'login'
          ? { handle: foundAccount?.handle }
          : { phone: phoneInput.trim() },
        code
      );
      if (out.needsRegistration) {
        setMode('signup');
        setSignupStep(3);
        onToast('Number verified. Create your character to continue.');
        return;
      }
      await onAuthComplete();
      onToast('Signed in to Astral Fantasy.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  /* ── Sign Up Step 3: Create character ────────────────────────────────── */
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = regName.trim();
    setErrorMsg(null);
    if (cleanName.length < 2) {
      setErrorMsg('Choose a character name (at least 2 characters).');
      return;
    }
    try {
      setBusy(true);
      await registerBotAccount(botApiUrl, {
        name: cleanName,
        classId: regClassId || 'warrior',
        raceId: regRaceId || 'human',
      });
      await onAuthComplete();
      onToast(`Welcome to Astral Fantasy, ${cleanName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create character.');
    } finally {
      setBusy(false);
    }
  };

  const botWaLink = meta?.botNumber
    ? `https://wa.me/${String(meta.botNumber).replace(/\D/g, '')}?text=${encodeURIComponent((meta.prefix || '.') + 'menu')}`
    : meta?.supportGroupLink ?? null;

  return (
    <div className="flex items-start lg:items-center justify-center pt-1 pb-2 sm:py-4 lg:min-h-[68vh]">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] rounded-3xl overflow-hidden bg-[#0a0908]">
        {/* Artwork Panel */}
        <div className="relative min-h-[170px] lg:min-h-[540px] bg-black overflow-hidden">
          <img
            src="/assets/login-art.jpg"
            alt="Astral Fantasy Realm"
            className="w-full h-full object-cover object-center opacity-85"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0.25) 45%, rgba(10,9,8,0.96) 100%)',
            }}
          />
          <div className="absolute top-5 left-5 flex items-center gap-3">
            <AstralBrandMark className="w-10 h-10" />
            <span className="text-sm font-extrabold tracking-tight text-white">
              Astral Fantasy
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-0 p-6 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--gold-ink)]">
              WhatsApp Bot Sync
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
              Your hunter profile, live from WhatsApp
            </h1>
            <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
              Sign in with your character name or phone number to manage your inventory, equipment, spins, and standings.
            </p>
          </div>
        </div>

        {/* Interactive Auth Panel */}
        <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex p-1 rounded-full bg-white/[0.05]" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    mode === 'login' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    mode === 'signup' ? 'gold-fill' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  aria-label="Continue browsing without signing in"
                  className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Browse as guest
                </button>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-2xl bg-[#2a1212] border border-[var(--bad)]/40 px-4 py-3 text-xs font-semibold text-[var(--bad)]"
              >
                {errorMsg}
              </div>
            )}

            {/* ── SIGN IN FLOW ── */}
            {mode === 'login' && loginStep === 1 && (
              <form onSubmit={handleFindAccount} className="space-y-4">
                <div>
                  <h2 className="text-xl font-extrabold">Sign in with your name</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Enter your Astral username or character name to find your WhatsApp account.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-username" className="block text-xs font-semibold text-[var(--muted)]">
                    Username or Character Name
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="e.g. Jasyne"
                    className="w-full px-4 py-3 rounded-xl bg-black/70 border border-white/[0.1] text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Searching...' : 'Find my account'}
                </button>
              </form>
            )}

            {mode === 'login' && loginStep === 2 && foundAccount && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-extrabold">Is this you?</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Confirm your character before we send a WhatsApp verification code.
                  </p>
                </div>

                <div className="rounded-2xl bg-black/70 p-4 flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full overflow-hidden shrink-0 bg-[#171512] flex items-center justify-center font-extrabold text-lg text-[var(--gold-ink)]">
                    {foundAccount.avatarUrl ? (
                      <img
                        src={foundAccount.avatarUrl}
                        alt={foundAccount.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      foundAccount.name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-base truncate">{foundAccount.name}</div>
                    <div className="text-xs text-[var(--muted)] mt-0.5 truncate">
                      {[
                        foundAccount.username ? `@${foundAccount.username}` : null,
                        foundAccount.level ? `Level ${foundAccount.level}` : null,
                        foundAccount.rank?.title ?? null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  The 6-digit code goes to{' '}
                  <strong className="text-[var(--ink)]">
                    {foundAccount.maskedPhone ?? 'the WhatsApp DM linked to this character'}
                  </strong>
                  .
                </p>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRequestOtp('login')}
                    className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Sending code...' : 'Send the code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFoundAccount(null);
                      setErrorMsg(null);
                      setLoginStep(1);
                    }}
                    className="btn-outline-gold w-full py-2.5 text-xs cursor-pointer"
                  >
                    That&apos;s not me
                  </button>
                </div>
              </div>
            )}

            {mode === 'login' && loginStep === 3 && (
              <form onSubmit={(e) => handleVerifyOtp(e, 'login')} className="space-y-5">
                <div>
                  <h2 className="text-xl font-extrabold">Enter the code</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">{sentNotice}</p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-otp-code" className="block text-xs font-semibold text-[var(--muted)]">
                    6-Digit WhatsApp Code
                  </label>
                  <input
                    id="login-otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpDigits}
                    onChange={(e) => setOtpDigits(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-4 py-3 rounded-xl bg-black/70 border border-white/[0.1] text-center text-xl font-extrabold tracking-[0.35em] text-[var(--gold-ink)] tabular-nums"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Verifying...' : 'Verify and sign in'}
                </button>

                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRequestOtp('login')}
                    className="hover:text-[var(--gold-ink)] font-semibold cursor-pointer"
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setLoginStep(1);
                    }}
                    className="hover:text-[var(--ink)] font-semibold cursor-pointer"
                  >
                    Use a different username
                  </button>
                </div>
              </form>
            )}

            {/* ── SIGN UP FLOW ── */}
            {mode === 'signup' && signupStep === 1 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRequestOtp('signup');
                }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-xl font-extrabold">Join Astral Fantasy</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Verify your WhatsApp number, then build your character.
                  </p>
                </div>

                {botWaLink && (
                  <div className="rounded-2xl bg-black/65 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--gold-ink)]">
                      <GoldIcon name="chat" className="w-4 h-4" />
                      <span>Step 1: Say hi to the bot first</span>
                    </div>
                    <p className="text-xs text-[var(--muted)] leading-relaxed">
                      WhatsApp only allows the bot to DM you after you message it first.
                    </p>
                    <a
                      href={botWaLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--gold-ink)] hover:underline"
                    >
                      Open WhatsApp Bot →
                    </a>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="signup-phone" className="block text-xs font-semibold text-[var(--muted)]">
                    WhatsApp Number (with country code)
                  </label>
                  <input
                    id="signup-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="e.g. 2348012345678"
                    className="w-full px-4 py-3 rounded-xl bg-black/70 border border-white/[0.1] text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Sending code...' : 'Send me a code'}
                </button>
              </form>
            )}

            {mode === 'signup' && signupStep === 2 && (
              <form onSubmit={(e) => handleVerifyOtp(e, 'signup')} className="space-y-5">
                <div>
                  <h2 className="text-xl font-extrabold">Enter the code</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">{sentNotice}</p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="signup-otp-code" className="block text-xs font-semibold text-[var(--muted)]">
                    6-Digit WhatsApp Code
                  </label>
                  <input
                    id="signup-otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpDigits}
                    onChange={(e) => setOtpDigits(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-4 py-3 rounded-xl bg-black/70 border border-white/[0.1] text-center text-xl font-extrabold tracking-[0.35em] text-[var(--gold-ink)] tabular-nums"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Verifying...' : 'Verify number'}
                </button>

                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRequestOtp('signup')}
                    className="hover:text-[var(--gold-ink)] font-semibold cursor-pointer"
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSignupStep(1);
                    }}
                    className="hover:text-[var(--ink)] font-semibold cursor-pointer"
                  >
                    Use another number
                  </button>
                </div>
              </form>
            )}

            {mode === 'signup' && signupStep === 3 && (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <h2 className="text-xl font-extrabold">Build your character</h2>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    Choose your name, class, and race to enter Astral Fantasy.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-name" className="block text-xs font-semibold text-[var(--muted)]">
                    Character Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    maxLength={20}
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="What should the leaderboard call you?"
                    className="w-full px-4 py-2.5 rounded-xl bg-black/70 border border-white/[0.1] text-sm text-[var(--ink)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="reg-class" className="block text-xs font-semibold text-[var(--muted)]">
                      Class
                    </label>
                    <select
                      id="reg-class"
                      value={regClassId}
                      onChange={(e) => setRegClassId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/70 border border-white/[0.1] text-sm text-[var(--ink)]"
                    >
                      {(meta?.classes ?? [{ id: 'warrior', name: 'Warrior', description: '' }]).map(
                        (c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        )
                      )}
                    </select>
                    {selectedClass?.description && (
                      <p className="text-[11px] text-[var(--muted)] line-clamp-2">
                        {selectedClass.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="reg-race" className="block text-xs font-semibold text-[var(--muted)]">
                      Race
                    </label>
                    <select
                      id="reg-race"
                      value={regRaceId}
                      onChange={(e) => setRegRaceId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/70 border border-white/[0.1] text-sm text-[var(--ink)]"
                    >
                      {(meta?.races ?? [{ id: 'human', name: 'Human', description: '' }]).map(
                        (r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        )
                      )}
                    </select>
                    {selectedRace?.description && (
                      <p className="text-[11px] text-[var(--muted)] line-clamp-2">
                        {selectedRace.description}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-gold w-full py-3 text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Creating character...' : 'Create my character'}
                </button>
              </form>
            )}
          </div>

          <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>Synced with WhatsApp RPG Bot</span>
            <span className="truncate max-w-[180px]">
              {botApiUrl.replace(/^https?:\/\//, '')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
