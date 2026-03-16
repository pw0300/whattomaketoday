export const getAuthHeaders = async (): Promise<Record<string, string>> => {
  try {
    const { auth } = await import('./firebaseService');
    const user = auth?.currentUser;
    if (!user) return {};
    const token = await user.getIdToken();
    if (!token) return {};
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
};
