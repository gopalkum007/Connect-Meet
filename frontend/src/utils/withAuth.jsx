import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const withAuth = (WrappedComponent) => {
  const AuthComponent = (props) => {
    const location = useLocation();
    const { token, isAuthLoading } = useAuth();
    const hasToken = !!(token || localStorage.getItem('token'));

    if (isAuthLoading) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            background: 'var(--background)',
            color: 'var(--text-muted)',
            fontSize: '0.95rem',
            fontWeight: 600
          }}
        >
          Restoring session...
        </div>
      );
    }

    if (!hasToken) {
      return <Navigate to="/auth" state={{ from: location }} replace />;
    }

    return <WrappedComponent {...props} />;
  };

  return AuthComponent;
};

export default withAuth;
