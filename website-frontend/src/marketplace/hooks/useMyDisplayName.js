import { useEffect, useState } from 'react';
import { authApi, joinFullName } from '../api/authApi';
import { decodeToken } from '../utils/jwt';
import { useAuthToken } from './useAuthToken';

// identity-service puts the username in the JWT subject; display-only fallback
// used while myInfo is unavailable.
export const tokenUserName = (token) => {
  const sub = decodeToken(token)?.sub;
  return typeof sub === 'string' && sub ? sub : null;
};

// Name of the signed-in user: "Nguyễn Văn A" from myInfo, the login id while
// that is unavailable, null when signed out.
export function useMyDisplayName() {
  const token = useAuthToken();
  const [displayName, setDisplayName] = useState(null);

  useEffect(() => {
    if (!token) {
      setDisplayName(null);
      return undefined;
    }
    let cancelled = false;
    const onProfileChange = (event) => {
      // Ignore a slower myInfo response started before the profile was saved.
      cancelled = true;
      setDisplayName(event.detail?.name || tokenUserName(token));
    };
    window.addEventListener('workgo-profile-changed', onProfileChange);
    authApi
      .getMyInfo()
      .then((res) => {
        if (cancelled) return;
        setDisplayName(joinFullName(res?.result) || tokenUserName(token));
      })
      .catch(() => {
        if (!cancelled) setDisplayName(tokenUserName(token));
      });
    return () => {
      cancelled = true;
      window.removeEventListener('workgo-profile-changed', onProfileChange);
    };
  }, [token]);

  return displayName;
}

export default useMyDisplayName;
