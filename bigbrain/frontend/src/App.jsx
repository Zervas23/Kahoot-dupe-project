import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import EditGame from './pages/EditGame';
import EditQuestion from './pages/EditQuestion';
import SessionResults from './pages/SessionResults';
import SessionControl from './pages/SessionControl';
import PlayJoin from './pages/PlayJoin';
import PlayGame from './pages/PlayGame';
import PlayerResults from './pages/PlayerResults';

// Protected route component
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();
  
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
};

// Public routes - redirect to dashboard if already authenticated
const PublicRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();
  
  if (isAuthenticated()) {
    return <Navigate to="/dashboard" replace />;
  }
  
  return children;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-gray-100">
          <Routes>
            {/* Auth Routes */}
            <Route path="/login" element={
              <PublicRoute>
                <Login />
              </PublicRoute>
            } />
            <Route path="/register" element={
              <PublicRoute>
                <Register />
              </PublicRoute>
            } />
            
            {/* Admin Routes */}
            <Route 
              path="/" 
              element={<Navigate to="/dashboard" replace />} 
            />
            <Route 
              path="/dashboard" 
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/game/:gameId" 
              element={
                <ProtectedRoute>
                  <EditGame />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/game/:gameId/question/:questionId" 
              element={
                <ProtectedRoute>
                  <EditQuestion />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/results/:sessionId" 
              element={
                <ProtectedRoute>
                  <SessionResults />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/session/:sessionId" 
              element={
                <ProtectedRoute>
                  <SessionControl />
                </ProtectedRoute>
              } 
            />
            
            {/* Player Routes - these don't require auth */}
            <Route path="/play" element={<PlayJoin />} />
            <Route path="/play/:sessionId" element={<PlayJoin />} />
            <Route path="/play/game/:playerId" element={<PlayGame />} />
            <Route path="/play/results/:playerId" element={<PlayerResults />} />
            
            {/* Redirect all other paths to login */}
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;