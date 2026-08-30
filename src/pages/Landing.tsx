import React, { useEffect, useState, useRef } from 'react';
import Alert from '../components/Alert';

interface LandingProps {
  googleClientId: string;
  allowMockLogin: boolean;
  onGoogleSuccess: (credential: string) => Promise<void>;
  onMockLogin: (email: string, name: string) => Promise<void>;
  error: string | null;
  setError: (err: string | null) => void;
}

export const Landing: React.FC<LandingProps> = ({
  googleClientId,
  allowMockLogin,
  onGoogleSuccess,
  onMockLogin,
  error,
  setError
}) => {
  const [mockEmail, setMockEmail] = useState('');
  const [mockName, setMockName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [googleSDKLoaded, setGoogleSDKLoaded] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);

  // Initialize Google Sign-in Button
  useEffect(() => {
    let checkInterval: any;

    const initGoogleSignIn = () => {
      // @ts-ignore
      if (window.google && window.google.accounts && googleClientId) {
        setGoogleSDKLoaded(true);
        clearInterval(checkInterval);
        try {
          // @ts-ignore
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: (response: any) => {
              setIsSubmitting(true);
              onGoogleSuccess(response.credential)
                .catch(() => {})
                .finally(() => setIsSubmitting(false));
            },
            auto_select: false,
            cancel_on_tap_outside: true
          });

          if (buttonRef.current) {
            // @ts-ignore
            window.google.accounts.id.renderButton(buttonRef.current, {
              theme: 'outline',
              size: 'large',
              width: 320,
              text: 'signin_with',
              shape: 'rectangular'
            });
          }
        } catch (err) {
          console.error('Error rendering Google button:', err);
        }
      }
    };

    // Poll for Google SDK load
    // @ts-ignore
    if (window.google && window.google.accounts) {
      initGoogleSignIn();
    } else {
      checkInterval = setInterval(initGoogleSignIn, 300);
    }

    return () => {
      if (checkInterval) clearInterval(checkInterval);
    };
  }, [googleClientId, googleSDKLoaded]);

  const handleMockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mockEmail) {
      setError('Please provide a mock email address.');
      return;
    }
    
    setIsSubmitting(true);
    setError(null);
    try {
      await onMockLogin(mockEmail, mockName);
    } catch (err: any) {
      // Error handled by parent
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="landing-hero fade-in">
      <span className="landing-badge">KEC Academic Portal</span>
      <h2>KEC Class CR Election</h2>
      <p>Vote for your Class Representative.</p>

      <div className="login-card">
        <h3>Voter Authentication</h3>
        <p style={{ fontSize: '0.875rem', marginBottom: '1.5rem' }}>
          Please sign in to proceed to the candidate list.
        </p>

        <Alert type="error" message={error || ''} onClose={() => setError(null)} />

        {isSubmitting && (
          <div style={{ margin: '1rem 0', color: 'var(--accent-color)', fontWeight: '600' }}>
            Authenticating credentials, please wait...
          </div>
        )}

        <div className="google-login-box">
          <div ref={buttonRef} className="google-button-wrapper"></div>
          {!googleSDKLoaded && !googleClientId && (
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              Waiting for Google Authentication SDK...
            </p>
          )}
          <p style={{ fontStyle: 'italic', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
            Notice: Only <strong>@kec.ac.in</strong> accounts can vote.
          </p>
        </div>

        {/* Development mock login block */}
        {allowMockLogin && (
          <div className="mock-login-section">
            <h4>Developer Mode: Fast Sign-In</h4>
            <p style={{ fontSize: '0.75rem', marginBottom: '1rem' }}>
              Test without real Google credentials. Set email to end in <strong>@kec.ac.in</strong> for students, or use the configured admin emails (e.g. <strong>admin@kec.ac.in</strong>) to test the admin features.
            </p>
            <form onSubmit={handleMockSubmit}>
              <div className="form-group">
                <label htmlFor="mock-email">Mock Email Address</label>
                <input
                  type="email"
                  id="mock-email"
                  className="form-control"
                  placeholder="23f41a0568@kec.ac.in or admin@kec.ac.in"
                  value={mockEmail}
                  onChange={(e) => setMockEmail(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="mock-name">Full Name (Optional)</label>
                <input
                  type="text"
                  id="mock-name"
                  className="form-control"
                  placeholder="Santhosh Kumar"
                  value={mockName}
                  onChange={(e) => setMockName(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
              <button
                type="submit"
                className="btn btn-secondary"
                style={{ width: '100%', marginTop: '0.5rem' }}
                disabled={isSubmitting}
              >
                Mock Log In
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default Landing;
