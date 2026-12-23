/**
 * Helper to identify if an email address represents a Head of Department (HOD).
 * Matches any email starting with "hod." and ending with "@sairam.edu.in" case-insensitively.
 * 
 * @param {string} email 
 * @returns {boolean}
 */
export const isHODEmail = (email) => {
  if (!email) return false;
  const lowerEmail = email.toLowerCase().trim();
  return lowerEmail.startsWith('hod.') && lowerEmail.endsWith('@sairam.edu.in');
};

/**
 * Identifies the user's role based on their email domain/prefix:
 * - admin@aptinexus.com -> admin
 * - hod.*@sairam.edu.in -> hod
 * - *@sairam.edu.in -> faculty
 * - *@sairamtap.edu.in -> student
 * 
 * @param {string} email
 * @returns {string} 'admin' | 'hod' | 'faculty' | 'student'
 */
export const getRoleFromEmail = (email) => {
  if (!email) return 'student';
  const lowerEmail = email.toLowerCase().trim();
  if (lowerEmail === 'admin@aptinexus.com') {
    return 'admin';
  }
  if (isHODEmail(lowerEmail)) {
    return 'hod';
  }
  if (lowerEmail.endsWith('@sairam.edu.in')) {
    return 'faculty';
  }
  if (lowerEmail.endsWith('@sairamtap.edu.in')) {
    return 'student';
  }
  return 'student'; // default fallback
};


/**
 * Maps HOD email prefix key to the full department string.
 * Example: hod.cse@sairam.edu.in -> Computer Science & Engineering
 * 
 * @param {string} email 
 * @returns {string}
 */
export const getDepartmentFromHODEmail = (email) => {
  if (!email) return 'General';
  const match = email.toLowerCase().trim().match(/^hod\.([a-z]+)@sairam\.edu\.in$/);
  if (!match) return 'General';
  const deptKey = match[1];
  const depts = {
    cse: 'Computer Science & Engineering',
    it: 'Information Technology',
    ai: 'Artificial Intelligence & ML',
    aids: 'Data Science',
    cyber: 'Cyber Security',
    ece: 'Electronics & Communication',
    eee: 'Electrical & Electronics',
    mech: 'Mechanical Engineering',
    civil: 'Civil Engineering',
    mba: 'MBA'
  };
  return depts[deptKey] || deptKey.toUpperCase();
};
