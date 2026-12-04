/**
 * BrainSync Backend Utility Helpers
 */

/**
 * Generates an 8-character uppercase alphanumeric study group invite code
 */
export const generateInviteCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export default {
  generateInviteCode,
};
