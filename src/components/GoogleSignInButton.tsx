import React, { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityApi {
  initialize(options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: { theme: 'outline'; size: 'large'; text: 'continue_with'; shape: 'rectangular'; width: string }
  ): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentityApi } };
  }
}

interface GoogleSignInButtonProps {
  disabled?: boolean;
  onCredential: (credential: string) => Promise<void>;
  onError: (message: string) => void;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  disabled = false,
  onCredential,
  onError,
}) => {
  const buttonRef = useRef<HTMLDivElement>(null);
  const credentialHandler = useRef(onCredential);
  const errorHandler = useRef(onError);
  const [clientId, setClientId] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    credentialHandler.current = onCredential;
    errorHandler.current = onError;
  }, [onCredential, onError]);

  useEffect(() => {
    let active = true;
    api.auth.googleConfig().then(({ googleClientId }) => {
      if (!active) return;
      if (!googleClientId) {
        setLoadError('Google sign-in is not configured for this deployment.');
        return;
      }
      setClientId(googleClientId);
    }).catch(() => {
      if (active) setLoadError('Could not load Google sign-in configuration. Please try again.');
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!clientId || !buttonRef.current) return;
    const script = document.getElementById('google-identity-script');
    let cancelled = false;

    const initialize = () => {
      if (cancelled || !buttonRef.current) return;
      const googleId = window.google?.accounts.id;
      if (!googleId) {
        setLoadError('Google sign-in did not load. Check your connection and try again.');
        return;
      }
      googleId.initialize({
        client_id: clientId,
        auto_select: false,
        cancel_on_tap_outside: true,
        callback: (response) => {
          if (!response.credential) {
            errorHandler.current('Google did not return a sign-in credential. Please try again.');
            return;
          }
          void credentialHandler.current(response.credential);
        },
      });
      googleId.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: String(Math.max(240, Math.min(360, buttonRef.current.clientWidth || 320))),
      });
      setLoadError('');
    };
    const onError = () => setLoadError('Google sign-in did not load. Check your connection and try again.');

    if (window.google?.accounts.id) {
      initialize();
    } else if (script) {
      script.addEventListener('load', initialize);
      script.addEventListener('error', onError);
    } else {
      setLoadError('Google sign-in is unavailable. Please reload the page.');
    }

    return () => {
      cancelled = true;
      script?.removeEventListener('load', initialize);
      script?.removeEventListener('error', onError);
    };
  }, [clientId]);

  return (
    <div>
      <div className="relative min-h-10">
        <div ref={buttonRef} className={disabled ? 'pointer-events-none opacity-60' : ''} />
        {disabled && <div className="absolute inset-0 cursor-wait" aria-hidden="true" />}
      </div>
      {loadError && <p role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-300">{loadError}</p>}
    </div>
  );
};
