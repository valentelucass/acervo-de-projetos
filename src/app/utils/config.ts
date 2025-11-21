export const AUTH_CONFIG = {
  DEFAULT_ADMIN: 'teste@teste.com',
  ADMIN_EMAILS: ['teste@teste.com', 'admin@lossantos.com']
};

export const isAdminEmail = (email?: string) => {
  if (!email) return false;
  const envAdmin = (window as any)['VITE_ADMIN_EMAIL'];
  if (envAdmin && email === envAdmin) return true;
  return AUTH_CONFIG.ADMIN_EMAILS.includes(email);
};

export const getAdminEmail = () => {
  const envAdmin = (window as any)['VITE_ADMIN_EMAIL'];
  return envAdmin || AUTH_CONFIG.DEFAULT_ADMIN;
};

export const CONFIG = {
  API_TIMEOUT: 10000
};

export const API_BASE_URL: string = (() => {
  const envUrl = (window as any)['VITE_API_URL'];
  if (envUrl && String(envUrl).trim()) return String(envUrl).trim();
  return 'http://localhost:3001';
})();

