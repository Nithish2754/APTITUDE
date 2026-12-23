/**
 * Validates that the provided email belongs to the correct institution domain based on role.
 * Normalized email is returned on success.
 *
 * @param {string} email - The raw email input from the form
 * @param {string} role - The role ('student', 'faculty', 'staff')
 * @returns {{ isValid: boolean, error?: string, normalizedEmail?: string }}
 */
export const validateInstitutionalEmail = (email, role) => {
  if (!email) {
    return { isValid: false, error: 'Please enter an email address.' };
  }

  const normalizedEmail = email.trim().toLowerCase();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(normalizedEmail)) {
    return { isValid: false, error: 'Please enter a valid email address.' };
  }

  if (role === 'student') {
    if (!normalizedEmail.endsWith('@sairamtap.edu.in')) {
      return {
        isValid: false,
        error: 'Students must register using their @sairamtap.edu.in email.'
      };
    }
  } else if (role === 'faculty' || role === 'staff') {
    // No specific domain validation for faculty/staff as requested
  } else {
    return {
      isValid: false,
      error: 'Invalid role selected.'
    };
  }

  return {
    isValid: true,
    normalizedEmail
  };
};
