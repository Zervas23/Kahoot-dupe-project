import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { joinSession, generateDemoGameResults } from '../services/playerService';

const PlayJoin = () => {
  const { sessionId: urlSessionId } = useParams();
  const location = useLocation();
  const [sessionId, setSessionId] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [joinMethod, setJoinMethod] = useState(urlSessionId ? 'url' : 'input');
  const [useDemoMode, setUseDemoMode] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    // Get sessionId from either path parameter or query parameter
    const queryParams = new URLSearchParams(location.search);
    const querySessionId = queryParams.get('sessionId');
    
    if (urlSessionId) {
      console.log('Using sessionId from URL path:', urlSessionId);
      setSessionId(urlSessionId);
      setJoinMethod('url');
    } else if (querySessionId) {
      console.log('Using sessionId from URL query parameter:', querySessionId);
      setSessionId(querySessionId);
      setJoinMethod('url');
    }

    // Check if demo mode is already enabled
    const demoModeEnabled = localStorage.getItem('use_demo_results') === 'true';
    setUseDemoMode(demoModeEnabled);
  }, [urlSessionId, location.search]);

  const handleJoin = async (e) => {
    e.preventDefault();
    
    if (!playerName.trim()) {
      setError("Please enter your name");
      return;
    }
    
    // For demo mode join
    if (useDemoMode) {
      setLoading(true);
      
      try {
        // Generate a random playerId for the demo
        const demoPlayerId = `demo-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
        
        // Store player information in localStorage
        localStorage.setItem('playerInfo', JSON.stringify({
          playerId: demoPlayerId,
          playerName,
          sessionId: 'demo-session'
        }));
        
        // Set demo mode in localStorage
        localStorage.setItem('use_demo_results', 'true');
        
        // Generate demo game results for this player
        generateDemoGameResults(demoPlayerId);
        
        // Skip game play and go directly to results
        navigate(`/play/results/${demoPlayerId}`);
      } catch (err) {
        console.error('Error creating demo game:', err);
        setError('Failed to create demo game. Please try again.');
      } finally {
        setLoading(false);
      }
      return;
    }
    
    // For regular join (non-demo mode)
    if (!sessionId.trim()) {
      setError("Please enter a session ID");
      return;
    }
    
    try {
      setLoading(true);
      setError(null);
      
      const response = await joinSession(sessionId, playerName);
      
      if (response && response.playerId) {
        // Store player information in localStorage
        localStorage.setItem('playerInfo', JSON.stringify({
          playerId: response.playerId,
          playerName,
          sessionId
        }));
        
        // Navigate to the game screen with the player ID
        navigate(`/play/game/${response.playerId}`);
      } else {
        throw new Error('Invalid response from server');
      }
    } catch (err) {
      console.error('Error joining game:', err);
      if (err.message.includes('Session is not active')) {
        setError('This game session is not currently active. Please check the session ID or try again later.');
      } else if (err.message.includes('already has a player with the name')) {
        setError('A player with this name has already joined the session. Please use a different name.');
      } else {
        setError(err.message || 'Failed to join the game. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchJoinMethod = () => {
    setJoinMethod(joinMethod === 'input' ? 'url' : 'input');
    if (joinMethod === 'url') {
      setSessionId('');
    }
    setError(null);
  };

  const toggleDemoMode = () => {
    const newDemoMode = !useDemoMode;
    setUseDemoMode(newDemoMode);
    localStorage.setItem('use_demo_results', newDemoMode.toString());
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4">
      <div className="bg-white p-8 rounded-lg shadow-lg max-w-md w-full">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-indigo-600">BigBrain</h1>
          <p className="text-gray-600 mt-2">Join a game session</p>
        </div>
        
        {error && (
          <div className="mb-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
            {error}
          </div>
        )}
        
        <div className="mb-6">
          <div className="flex justify-center space-x-4">
            <button
              type="button"
              onClick={() => setJoinMethod('input')}
              className={`px-4 py-2 rounded-lg ${
                joinMethod === 'input' && !useDemoMode
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              Enter Session ID
            </button>
            <button
              type="button"
              onClick={() => setJoinMethod('url')}
              className={`px-4 py-2 rounded-lg ${
                joinMethod === 'url' && !useDemoMode
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              Join via URL
            </button>
            <button
              type="button"
              onClick={toggleDemoMode}
              className={`px-4 py-2 rounded-lg ${
                useDemoMode
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              Demo Mode
            </button>
          </div>
        </div>
        <form onSubmit={handleJoin} className="space-y-6">
          {joinMethod === 'input' && (
            <div>
              <label htmlFor="sessionId" className="block text-sm font-medium text-gray-700">
                Session ID
              </label>
              <input
                id="sessionId"
                name="sessionId"
                type="text"
                required
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="Enter session ID"
                autoFocus
              />
            </div>
          )}
          
          {joinMethod === 'url' && (
            <div>
              <label htmlFor="urlSessionId" className="block text-sm font-medium text-gray-700">
                Session ID from URL
              </label>
              <input
                id="urlSessionId"
                name="urlSessionId"
                type="text"
                value={sessionId || ''}
                readOnly
                className="mt-1 block w-full px-3 py-2 border border-gray-300 bg-gray-100 rounded-md shadow-sm text-gray-500"
                placeholder="Session ID from URL"
              />
              {!sessionId && (
                <p className="text-sm text-red-500 mt-1">
                  No session ID found in URL. Please use the other method or get a valid URL from the game host.
                </p>
              )}
            </div>
          )}
          
          {useDemoMode && (
            <div className="bg-indigo-50 p-4 rounded-lg mb-4">
              <h3 className="font-medium text-indigo-700 mb-2">Demo Mode Enabled</h3>
              <p className="text-sm text-indigo-600 mb-2">
                This will create a demo game with pre-populated results to test the results screen functionality.
              </p>
            </div>
          )}
          
          <div>
            <label htmlFor="playerName" className="block text-sm font-medium text-gray-700">
              Your Name
            </label>
            <input
              id="playerName"
              name="playerName"
              type="text"
              required
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="Enter your name"
              autoFocus={joinMethod === 'url' || useDemoMode}
            />
          </div>
          
          <div>
            <button
              type="submit"
              disabled={loading || (joinMethod === 'url' && !sessionId && !useDemoMode)}
              className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
            >
              {loading ? 'Processing...' : useDemoMode ? 'Show Demo Results' : 'Join Game'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PlayJoin; 