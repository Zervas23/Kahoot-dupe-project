import React, { createContext, useState, useContext, useEffect } from 'react';

// Create a context for authentication
const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user')) || null);
  
  // Update localStorage when token or user changes
  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
    
    if (user) {
      localStorage.setItem('user', JSON.stringify(user));
    } else {
      localStorage.removeItem('user');
    }
  }, [token, user]);
  
  // Login function
  const login = (newToken, userData) => {
    setToken(newToken);
    setUser(userData);
  };
  
  // Logout function - simplified and more robust
  const logout = () => {
    // First clear local state
    setToken(null);
    setUser(null);
    
    // Then attempt API call, but don't wait for it
    // This ensures UI flow continues even if API fails
    fetch('http://localhost:5005/admin/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      }
    }).catch(error => {
      console.error('Logout API error:', error);
      // We already cleared local state, so no further action needed
    });
    
    return true;
  };
  
  // Check if user is authenticated
  const isAuthenticated = () => !!token;
  
  // Provide context value to children
  return (
    <AuthContext.Provider value={{ token, user, login, logout, isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use the auth context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};