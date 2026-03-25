import { fileToDataUrl } from '../helpers';

const BASE_URL = 'http://localhost:5005';

/**
 * Register a new admin user
 * @param {string} email - User email
 * @param {string} password - User password
 * @param {string} name - User name
 * @returns {Promise<object>} - Promise resolving to token object
 */
export const register = async (email, password, name) => {
  const response = await fetch(`${BASE_URL}/admin/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      name,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Registration failed');
  }
  
  return data;
};

/**
 * Login as admin user
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Promise<object>} - Promise resolving to token object
 */
export const login = async (email, password) => {
  const response = await fetch(`${BASE_URL}/admin/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Login failed');
  }
  
  return data;
};

/**
 * Logout admin user
 * @param {string} token - JWT token
 * @returns {Promise<void>} - Promise resolving to nothing
 */
export const logout = async (token) => {
  const response = await fetch(`${BASE_URL}/admin/auth/logout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || 'Logout failed');
  }
}; 