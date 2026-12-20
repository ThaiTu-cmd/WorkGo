import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import GoogleLoginButton from '@/components/pages/auth/GoogleLoginButton';
import { useLocale } from 'next-intl';
import React, { useState, useEffect, useRef } from 'react';
import { X, Lock, User, Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import styles from './AuthModal.module.css';
import { localizedPagePath } from '@/lib/routes';
import AuthSplitShell from '@/components/pages/auth/AuthSplitShell';
import PasswordInput from '@/components/pages/auth/PasswordInput';
import { validateRegisterPasswords } from '@/components/pages/auth/authValidation';
import { phoneSchema } from '@/components/pages/auth/authValidation';
import { useFocusTrap } from '../../../hooks/useFocusTrap';
import { authApi } from '../../../api/authApi';
export default function AuthModal({
  initialMode = 'login',
  onClose,
  onLoginSuccess
}) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const validationTr=useTranslations("authValidation");
  const authTr = useTranslations("authUi");
  const locale = useLocale();
  const [mode, setMode] = useState(initialMode);
  const [resetNonce, setResetNonce] = useState(0);
  const [formData, setFormData] = useState({
    userName: '',
    password: '',
    confirmPassword: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    role: 'CLIENT'
  });
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const closeBtnRef = useRef(null);
  const trapRef = useRef(null);
  // F3: keep Tab cycling inside the dialog.
  useFocusTrap(trapRef, true);

  // R3: Escape closes the modal; focus lands on Close for keyboard users.
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    if (closeBtnRef.current) closeBtnRef.current.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const handleChange = e => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };
  const switchMode = () => {
    setMode(current => current === 'login' ? 'register' : 'login');
    setFormData(current => ({
      ...current,
      confirmPassword: ''
    }));
    setResetNonce(current => current + 1);
    setFeedback(null);
  };
  const handleSubmit = async e => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    const cleanUserName = (formData.userName || '').trim();
    const cleanEmail = (formData.email || '').trim();
    const cleanPhone = (formData.phone || '').trim();
    const cleanFirstName = (formData.firstName || '').trim();
    const cleanLastName = (formData.lastName || '').trim();
    if (mode === 'login') {
      try {
        const token = await authApi.login(cleanUserName, formData.password);
        if (!token) throw new Error(tr("m9"));
        setFeedback({
          type: 'success',
          message: tr("m10", {
            p0: cleanUserName
          })
        });
        // Show the welcome feedback briefly, then close and let the shell land
        // on the signed-in default view (catalog).
        setTimeout(() => {
          onClose();
          onLoginSuccess && onLoginSuccess();
        }, 800);
      } catch (err) {
        setFeedback({
          type: 'error',
          message: err?.status === 401 || err?.status === 400 || err?.status === 404 ? tr("m11") : err?.status === 0 || err?.status && err.status >= 500 ? tr("m12") : tr("m1448", {
            p0: err?.message || tr("m1303")
          })
        });
      }
    } else {
      const phone = phoneSchema.safeParse(cleanPhone);
      if (!phone.success) {
        setFeedback({ type: 'error', message: validationTr(phone.error.issues[0]?.message || 'phoneInvalid') });
        setLoading(false);
        return;
      }
      const pwErr = validateRegisterPasswords(formData.password, formData.confirmPassword);
      if (pwErr) {
        setFeedback({
          type: 'error',
          message: validationTr(pwErr)
        });
        setLoading(false);
        return;
      }
      try {
        // identity-service has no role field on registration (see BACKEND_GAPS.md).
        await authApi.register({
          firstName: cleanFirstName,
          lastName: cleanLastName,
          userName: cleanUserName,
          password: formData.password,
          email: cleanEmail,
          phone: phone.data
        });
        setFeedback({
          type: 'success',
          message: tr("m14")
        });
        setTimeout(() => {
          setFormData(current => ({
            ...current,
            confirmPassword: ''
          }));
          setResetNonce(current => current + 1);
          setMode('login');
        }, 1000);
      } catch (err) {
        setFeedback({
          type: 'error',
          message: tr("m1449", {
            p0: err?.message || tr("m1303")
          })
        });
      }
    }
    setLoading(false);
  };
  return <div className={styles.modalBackdrop} onClick={onClose}>
      <div className={styles.modalBox} ref={trapRef} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={mode === 'login' ? tr("m16") : tr("m17")}>
        <button type="button" ref={closeBtnRef} className={styles.closeBtn} onClick={onClose} aria-label={uiCopy('c207bd886ad')}>
          <X size={20} />
        </button>
        <AuthSplitShell mode={mode} onSwitch={switchMode} variant="modal">
        <div className={styles.formContent}>
        <div className={styles.modalHeader}>
          <div className={styles.logoPill}>
            <span>{uiCopy('cfcb5f40df9')}</span>
          </div>
          <h2 className={styles.modalTitle}>
            {mode === 'login' ? tr("m16") : tr("m17")}
          </h2>
          <p className={styles.modalSubtitle}>
            {mode === 'login' ? tr("m18") : tr("m19")}
          </p>
        </div>

        {/* Notification feedback */}
        {feedback && <div className={`${styles.feedbackBox} ${feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError}`}>
            {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{feedback.message}</span>
          </div>}

        {/* Form */}
        <form onSubmit={handleSubmit} className={styles.authForm}>
          {mode === 'register' && <div className={styles.nameRow}>
              <div className={styles.inputGroup}>
                <label className={styles.inputLabel}>{tr("m37")}</label>
                <input type="text" name="lastName" required placeholder={tr("m20")} value={formData.lastName} onChange={handleChange} className={styles.inputField} />
              </div>
              <div className={styles.inputGroup}>
                <label className={styles.inputLabel}>{tr("m38")}</label>
                <input type="text" name="firstName" required placeholder={tr("m21")} value={formData.firstName} onChange={handleChange} className={styles.inputField} />
              </div>
            </div>}

          <div className={styles.inputGroup}>
            <label className={styles.inputLabel}>
              {mode === 'login' ? tr("m22") : tr("m23")}
            </label>
            <div className={styles.fieldWithIcon}>
              <User size={18} className={styles.fieldIcon} />
              <input type="text" name="userName" required placeholder={mode === 'login' ? tr("m24") : tr("m25")} value={formData.userName} onChange={handleChange} className={styles.inputField} />
            </div>
          </div>

          {mode === 'register' && <div className={styles.inputGroup}>
              <label className={styles.inputLabel}>{tr("m40")}</label>
              <div className={styles.fieldWithIcon}>
                <Mail size={18} className={styles.fieldIcon} />
                <input type="email" name="email" required placeholder={uiCopy('c7b17fb0bd1')} value={formData.email} onChange={handleChange} className={styles.inputField} />
              </div>
            </div>}

          {mode === 'register' && <div className={styles.inputGroup}>
              <label className={styles.inputLabel}>{authTr('phoneLabel')}</label>
              <input type="tel" name="phone" required autoComplete="tel" placeholder="0901234567" value={formData.phone} onChange={handleChange} className={styles.inputField} />
            </div>}

          <div className={styles.inputGroup}>
            <label className={styles.inputLabel} htmlFor="auth-modal-password">{tr("m41")}</label>
            <PasswordInput
              id="auth-modal-password"
              name="password"
              key={`pw-${mode}-${resetNonce}`}
              required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              value={formData.password}
              onChange={handleChange}
              leftIcon={<Lock size={18} />}
              inputClassName={`${styles.inputField} ${styles.passwordField}`}
              showLabel={authTr("showPassword")}
              hideLabel={authTr("hidePassword")}
            />
          </div>

          {mode === 'register' && <div className={styles.inputGroup}>
              <label className={styles.inputLabel} htmlFor="auth-modal-confirm-password">{authTr("confirmPasswordLabel")}</label>
              <PasswordInput
                id="auth-modal-confirm-password"
                name="confirmPassword"
                key={`cpw-${mode}-${resetNonce}`}
                required
                autoComplete="new-password"
                placeholder={authTr("confirmPasswordPlaceholder")}
                value={formData.confirmPassword}
                onChange={handleChange}
                leftIcon={<Lock size={18} />}
                inputClassName={`${styles.inputField} ${styles.passwordField}`}
                showLabel={authTr("showPassword")}
                hideLabel={authTr("hidePassword")}
              />
            </div>}

          <button type="submit" className={styles.submitBtn} disabled={loading}>
            {loading ? tr("m26") : mode === 'login' ? tr("m27") : tr("m28")}
          </button>
        </form>

        {/* Footer info */}
        <div className={styles.modalFooter}>
            {mode === 'login' && <GoogleLoginButton />}
            {mode === 'login' && <a href={localizedPagePath(locale, 'password-reset')}>{authTr('forgotPassword')}</a>}
          {mode === 'login' && <a href={`/${locale}/security-support`}>{authTr('securitySupportLink')}</a>}
          <span className={styles.helperText}>
            {mode === 'login' ? tr("m29") : tr("m30")}
            <button type="button" className={styles.switchModeBtn} onClick={switchMode}>
              {mode === 'login' ? tr("m31") : tr("m32")}
            </button>
          </span>
        </div>
        </div>
        </AuthSplitShell>
      </div>
    </div>;
}
