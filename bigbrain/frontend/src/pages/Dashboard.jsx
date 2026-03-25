import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchGames, createGame, deleteGame, startGameSession, endGameSession, getPlayUrl, updateGame, generateDemoSessionResults } from '../services/gameService';

const Dashboard = () => {
  const { user, token, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isCreatingGame, setIsCreatingGame] = useState(false);
  const [newGameName, setNewGameName] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [showResultsPromptModal, setShowResultsPromptModal] = useState(false);
  const [showDemoResultsModal, setShowDemoResultsModal] = useState(false);
  const [gameToDelete, setGameToDelete] = useState(null);
  const [sessionGame, setSessionGame] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [endedSessionId, setEndedSessionId] = useState(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [sessionStarting, setSessionStarting] = useState(false);
  const [sessionEnding, setSessionEnding] = useState(false);
  const [initialGamesLoaded, setInitialGamesLoaded] = useState(false);
  const [uploadedGameFile, setUploadedGameFile] = useState(null);
  const [uploadErrorText, setUploadErrorText] = useState('');
  const [uploadedGameData, setUploadedGameData] = useState(null);
  const [demoNumPlayers, setDemoNumPlayers] = useState(5);
  const [demoNumQuestions, setDemoNumQuestions] = useState(5);
  const navigate = useNavigate();
  
  // Fetch games on component mount
  useEffect(() => {
    const loadGames = async () => {
      try {
        setLoading(true);
        console.log('Fetching games with token:', token ? 'Token exists' : 'No token');
        const response = await fetchGames(token);
        console.log('Games response:', response);
        
        // Process each game to check for locally stored questions
        const processedGames = response.games.map(game => {
          // Check if we have questions stored for this game
          const storedQuestions = localStorage.getItem(`game_${game.id}_questions`);
          if (storedQuestions && (!game.questions || game.questions.length === 0)) {
            console.log(`Found stored questions for game ${game.id}:`, JSON.parse(storedQuestions));
            // Create a new game object with the stored questions
            return {
              ...game,
              questions: JSON.parse(storedQuestions)
            };
          }
          return game;
        });
        
        setGames(processedGames || []);
        setError(null);
        setInitialGamesLoaded(true);
      } catch (err) {
        console.error('Error loading games:', err);
        setError('Failed to load games. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    
    if (token) {
      loadGames();
    }
  }, [token]);
  
  const handleLogout = () => {
    setIsLoggingOut(true);
    logout();
    setIsLoggingOut(false);
    navigate('/login');
  };
  
  const handleCreateGame = async (e) => {
    e.preventDefault();
    
    if (!newGameName.trim()) {
      return;
    }
    
    try {
      setIsCreatingGame(true);
      
      // Create game data object with optional uploaded questions
      let gameData = {
        name: newGameName,
        owner: user.email,
        questions: []
      };
      
      // If we have validated uploaded game data, use it
      if (uploadedGameData) {
        gameData = { ...gameData, ...uploadedGameData };
      }
      
      // Pass the user's email to the createGame function
      const response = await createGame(token, newGameName, user.email);
      
      // Check if response contains the gameId
      if (response && response.gameId) {
        // If we have uploaded game data with questions, update the created game
        if (uploadedGameData && uploadedGameData.questions && uploadedGameData.questions.length > 0) {
          console.log('Updating game with uploaded questions:', uploadedGameData.questions.length);
          await updateGame(token, response.gameId, { 
            ...gameData,
            id: response.gameId
          });
        }
        
        // Add the new game to the games list
        setGames([
          ...games,
          {
            id: response.gameId,
            name: newGameName,
            questions: uploadedGameData?.questions || [],
            createdAt: new Date().toISOString(),
            owner: user.email,
            thumbnail: uploadedGameData?.thumbnail || null,
            active: null,
            oldSessions: []
          },
        ]);
        
        // Reset form and close modal
        setNewGameName('');
        setUploadedGameFile(null);
        setUploadedGameData(null);
        setUploadErrorText('');
        setShowCreateModal(false);
        
        // Refresh the games list to ensure data consistency
        const refreshedGames = await fetchGames(token);
        if (refreshedGames && refreshedGames.games) {
          setGames(refreshedGames.games);
        }
      } else {
        throw new Error('Invalid response from server');
      }
    } catch (err) {
      setError(`Failed to create game: ${err.message}`);
      console.error('Create game error:', err);
    } finally {
      setIsCreatingGame(false);
    }
  };
  
  // Validate uploaded game file
  const validateGameFile = (fileContent) => {
    try {
      // Parse the JSON content
      const gameData = JSON.parse(fileContent);
      
      // Check if the structure is valid
      if (!gameData.questions || !Array.isArray(gameData.questions)) {
        throw new Error('Invalid game data: questions array is missing or invalid');
      }
      
      // Validate each question
      gameData.questions.forEach((question, index) => {
        if (!question.text) {
          throw new Error(`Question ${index + 1} is missing text`);
        }
        
        if (!question.answers || !Array.isArray(question.answers) || question.answers.length === 0) {
          throw new Error(`Question ${index + 1} has no answers`);
        }
        
        // Ensure we have at least one correct answer
        const hasCorrectAnswer = question.answers.some(answer => 
          answer.isCorrect === true || answer.correct === true
        );
        
        if (!hasCorrectAnswer) {
          throw new Error(`Question ${index + 1} has no correct answer`);
        }
        
        // Ensure timeLimit exists
        if (!question.timeLimit && !question.duration) {
          throw new Error(`Question ${index + 1} is missing timeLimit/duration`);
        }
      });
      
      return { isValid: true, data: gameData };
    } catch (error) {
      console.error('Game file validation error:', error);
      return { isValid: false, error: error.message };
    }
  };
  // Handle file upload
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Check file extension
    const fileExt = file.name.split('.').pop().toLowerCase();
    if (fileExt !== 'json') {
      setUploadErrorText('Only .json files are supported');
      setUploadedGameFile(null);
      setUploadedGameData(null);
      return;
    }
    
    setUploadedGameFile(file);
    setUploadErrorText('');
    
    // Read and validate file content
    const reader = new FileReader();
    reader.onload = (event) => {
      const fileContent = event.target.result;
      const validationResult = validateGameFile(fileContent);
      
      if (validationResult.isValid) {
        setUploadedGameData(validationResult.data);
        setUploadErrorText('');
      } else {
        setUploadErrorText(validationResult.error);
        setUploadedGameData(null);
      }
    };
    
    reader.readAsText(file);
  };
  
  // Clear uploaded file
  const clearUploadedFile = () => {
    setUploadedGameFile(null);
    setUploadedGameData(null);
    setUploadErrorText('');
  };
  
  const handleDeleteGame = async () => {
    if (!gameToDelete) return;
    
    try {
      console.log('Handling delete for game:', gameToDelete);
      setError(null);
      
      const success = await deleteGame(token, gameToDelete.id);
      
      if (success) {
        console.log('Game deleted successfully, updating UI');
        // Remove the deleted game from the games list
        setGames(games.filter(game => game.id !== gameToDelete.id));
        
        // Close the modal
        setShowDeleteModal(false);
        setGameToDelete(null);
      } else {
        throw new Error('Failed to delete game: unknown error');
      }
    } catch (err) {
      console.error('Error in handleDeleteGame:', err);
      setError(`Failed to delete game: ${err.message}`);
    }
  };
  
  // Calculate total duration for each game
  const getGameDuration = (game) => {
    let questions = game.questions || [];
    
    // If no questions, check localStorage
    if (questions.length === 0) {
      const storedQuestions = localStorage.getItem(`game_${game.id}_questions`);
      if (storedQuestions) {
        questions = JSON.parse(storedQuestions);
      }
    }
    
    if (questions.length === 0) {
      return 0;
    }
    
    return questions.reduce((total, question) => {
      return total + (question.timeLimit || 0);
    }, 0);
  };
  
  // Open game edit page
  const navigateToGame = (gameId) => {
    console.log('Navigating to game with ID:', gameId);
    if (gameId) {
      navigate(`/game/${gameId}`);
    } else {
      console.error('Cannot navigate: gameId is undefined');
    }
  };
  
  // Calculate questions count for each game
  const getQuestionsCount = (game) => {
    let questions = game.questions || [];
    
    // If no questions, check localStorage
    if (questions.length === 0) {
      const storedQuestions = localStorage.getItem(`game_${game.id}_questions`);
      if (storedQuestions) {
        questions = JSON.parse(storedQuestions);
      }
    }
    
    return questions.length;
  };
  
  // Check if any game is currently active
  // Only count games as active if they were active on initial load, not ones we just started
  const activeGameExists = initialGamesLoaded && games.some(game => 
    game.active !== null && (!sessionGame || game.id !== sessionGame.id)
  );
  const activeGame = initialGamesLoaded ? games.find(game => 
    game.active !== null && (!sessionGame || game.id !== sessionGame.id)
  ) : null;
  
  // Handle start game session
  const handleStartSession = async (game) => {
    if (!game) return;
    
    try {
      setSessionStarting(true);
      setError(null);
      
      // Check if there's already an active game that needs to be stopped
      const currentActiveGame = games.find(g => g.active !== null);
      if (currentActiveGame && currentActiveGame.id !== game.id) {
        // End the current active session first
        console.log('Stopping current active game before starting a new one:', currentActiveGame.id);
        const stopResponse = await endGameSession(token, currentActiveGame.id);
        
        if (!stopResponse.success) {
          throw new Error('Failed to stop the current active game');
        }
        
        // Update the stopped game in the games state
        const updatedGames = games.map(g => {
          if (g.id === currentActiveGame.id) {
            return { 
              ...g, 
              active: null,
              oldSessions: g.oldSessions ? [...g.oldSessions, g.active] : [g.active]
            };
          }
          return g;
        });
        
        setGames(updatedGames);
      }
      
      // Now start the new game session
      const response = await startGameSession(token, game.id);
      
      if (response.success) {
        console.log('Game session started successfully');
        // Update the game's active status
        const updatedGames = games.map(g => {
          if (g.id === game.id) {
            return { ...g, active: response.sessionId };
          }
          // Ensure any other games are not active
          if (g.active !== null && g.id !== game.id) {
            return { 
              ...g, 
              active: null,
              oldSessions: g.oldSessions ? [...g.oldSessions, g.active] : [g.active]
            };
          }
          return g;
        });
        
        setGames(updatedGames);
        setSessionGame(game);
        setSessionId(response.sessionId);
        setShowSessionModal(true);
      } else {
        throw new Error('Failed to start game session: unknown error');
      }
    } catch (err) {
      console.error('Error in handleStartSession:', err);
      setError(`Failed to start game session: ${err.message}`);
    } finally {
      setSessionStarting(false);
    }
  };
  // Handle stop game session
  const handleEndSession = async (game) => {
    if (!game || !game.active) return;
    
    try {
      setSessionEnding(true);
      setError(null);
      
      const response = await endGameSession(token, game.id);
      
      if (response.success) {
        console.log('Game session ended successfully');
        // Store the session ID before updating the game state
        const endedSessionId = game.active;
        
        // Update the game's active status
        const updatedGames = games.map(g => {
          if (g.id === game.id) {
            return { 
              ...g, 
              active: null,
              oldSessions: g.oldSessions ? [...g.oldSessions, endedSessionId] : [endedSessionId]
            };
          }
          return g;
        });
        
        setGames(updatedGames);
        
        // Set the ended session ID and show the results prompt
        setEndedSessionId(endedSessionId);
        setShowResultsPromptModal(true);
      } else {
        throw new Error('Failed to end game session: unknown error');
      }
    } catch (err) {
      console.error('Error in handleEndSession:', err);
      setError(`Failed to end game session: ${err.message}`);
    } finally {
      setSessionEnding(false);
    }
  };

  // Handle copy session link
  const handleCopyLink = async () => {
    if (!sessionId) return;
    
    const playUrl = getPlayUrl(sessionId);
    
    try {
      await navigator.clipboard.writeText(playUrl);
      setCopySuccess(true);
      
      // Reset the success message after 3 seconds
      setTimeout(() => {
        setCopySuccess(false);
      }, 3000);
    } catch (err) {
      console.error('Error copying text:', err);
      setError('Failed to copy to clipboard');
    }
  };

  // Navigate to game results page
  const navigateToResults = (sessionId) => {
    if (sessionId) {
      navigate(`/results/${sessionId}`);
    }
  };

  // Handle creating a demo session and viewing results
  const handleCreateDemoSession = () => {
    // Generate a unique session ID for the demo
    const demoSessionId = `demo-${Date.now()}`;
    
    // Enable demo mode in localStorage
    localStorage.setItem('use_demo_results', 'true');
    
    // Generate demo results with specified number of players and questions
    generateDemoSessionResults(demoSessionId, demoNumPlayers, demoNumQuestions);
    
    // Close the modal
    setShowDemoResultsModal(false);
    
    // Navigate to the results page
    navigate(`/results/${demoSessionId}`);
  };
  
  return (
    <div className="min-h-screen bg-gray-100">
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              <div className="flex-shrink-0 flex items-center">
                <h1 className="text-xl font-bold text-indigo-600">BigBrain</h1>
              </div>
            </div>
            <div className="flex items-center">
              <span className="text-gray-700 mr-4">{user?.email}</span>
              <button
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
              >
                {isLoggingOut ? 'Logging out...' : 'Logout'}
              </button>
            </div>
          </div>
        </div>
      </nav>
      
      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          <div className="mb-6 flex justify-between items-center">
            <h1 className="text-2xl font-semibold text-gray-900">Your Games</h1>
            <div className="flex space-x-4">
              <button
                onClick={() => setShowDemoResultsModal(true)}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500"
              >
                Demo Results
              </button>
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                Create New Game
              </button>
            </div>
          </div>
          
          {error && (
            <div className="mb-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
              {error}
            </div>
          )}
          
          {activeGameExists && (
            <div className="mb-4 bg-blue-100 border border-blue-400 text-blue-700 px-4 py-3 rounded relative">
              <p>
                There is already an active game session: <strong>{activeGame?.name}</strong>. 
                You must stop this game before starting another one.
              </p>
              <p className="mt-2">
                <button
                  onClick={() => navigate(`/session/${activeGame?.active}`)}
                  className="text-blue-700 underline hover:text-blue-900"
                >
                  Go to active session
                </button>
              </p>
            </div>
          )}
          
          {loading ? (
            <div className="flex justify-center">
              <p className="text-gray-500">Loading games...</p>
            </div>
          ) : games.length === 0 ? (
            <div className="bg-white shadow rounded-lg p-6 text-center">
              <p className="text-gray-500">You haven't created any games yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {games.map((game) => (
                <div key={game.id} className="bg-white overflow-hidden shadow rounded-lg">
                  <div 
                    className="p-4 cursor-pointer" 
                    onClick={() => {
                      console.log('Card clicked, game:', game);
                      navigateToGame(game.id);
                    }}
                  >
                    {game.thumbnail ? (
                      <img 
                        src={game.thumbnail} 
                        alt={game.name} 
                        className="w-full h-48 object-cover rounded-md mb-4" 
                      />
                    ) : (
                      <div className="w-full h-48 bg-gray-200 rounded-md mb-4 flex items-center justify-center">
                        <span className="text-gray-400">No Thumbnail</span>
                      </div>
                    )}
                    <h3 className="text-lg font-medium text-gray-900">{game.name}</h3>
                    <div className="mt-2 flex justify-between text-sm text-gray-500">
                      <p>{getQuestionsCount(game)} Questions</p>
                      <p>{getGameDuration(game)} seconds</p>
                    </div>
                    {game.active && (
                      <div className="mt-2 bg-green-100 text-green-800 py-1 px-2 text-sm rounded">
                        Active Session: {game.active}
                      </div>
                    )}
                  </div>
                  <div className="bg-gray-50 px-4 py-3 flex justify-end space-x-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        console.log('Delete button clicked for game:', game);
                        setGameToDelete(game);
                        setShowDeleteModal(true);
                      }}
                      className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-red-700 bg-red-100 hover:bg-red-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                    >
                      Delete
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        console.log('Edit button clicked for game:', game);
                        navigateToGame(game.id);
                      }}
                      className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-indigo-700 bg-indigo-100 hover:bg-indigo-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                    >
                      Edit
                    </button>
                    {game.active ? (
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEndSession(game);
                          }}
                          disabled={sessionEnding}
                          className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-yellow-700 bg-yellow-100 hover:bg-yellow-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500"
                        >
                          {sessionEnding ? 'Stopping...' : 'Stop Game'}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSessionGame(game);
                            setSessionId(game.active);
                            setShowSessionModal(true);
                          }}
                          className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-blue-700 bg-blue-100 hover:bg-blue-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                        >
                          Share
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/session/${game.active}`);
                          }}
                          className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-green-700 bg-green-100 hover:bg-green-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                        >
                          Control
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartSession(game);
                        }}
                        disabled={
                          sessionStarting || 
                          getQuestionsCount(game) === 0 || 
                          (activeGameExists && (!activeGame || game.id !== activeGame.id))
                        }
                        className={`inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded ${
                          getQuestionsCount(game) === 0 || 
                          (activeGameExists && (!activeGame || game.id !== activeGame.id))
                            ? 'text-gray-500 bg-gray-100 cursor-not-allowed'
                            : 'text-green-700 bg-green-100 hover:bg-green-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500'
                        }`}
                        title={activeGameExists && (!activeGame || game.id !== activeGame.id) ? "Another game is already active" : ""}
                      >
                        {sessionStarting ? 'Starting...' : 'Start Game'}
                      </button>
                    )}
                    {game.oldSessions && game.oldSessions.length > 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigateToResults(game.oldSessions[game.oldSessions.length - 1]);
                        }}
                        className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-purple-700 bg-purple-100 hover:bg-purple-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500"
                      >
                        Results
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
      
      {/* Create Game Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center p-4 z-40">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 relative z-50">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Create New Game</h2>
            
            <form onSubmit={handleCreateGame}>
              <div className="mb-4">
                <label htmlFor="gameName" className="block text-sm font-medium text-gray-700 mb-1">
                  Game Name
                </label>
                <input
                  id="gameName"
                  type="text"
                  value={newGameName}
                  onChange={(e) => setNewGameName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                  placeholder="Enter game name"
                  required
                />
              </div>
              
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Game Data (Optional)
                </label>
                <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-md">
                  <div className="space-y-1 text-center">
                    {!uploadedGameFile ? (
                      <>
                        <svg className="mx-auto h-12 w-12 text-gray-400" stroke="currentColor" fill="none" viewBox="0 0 48 48">
                          <path d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <div className="flex text-sm text-gray-600">
                          <label htmlFor="file-upload" className="relative cursor-pointer rounded-md font-medium text-indigo-600 hover:text-indigo-500">
                            <span>Upload a game file</span>
                            <input 
                              id="file-upload" 
                              name="file-upload" 
                              type="file" 
                              className="sr-only" 
                              accept=".json"
                              onChange={handleFileUpload}
                            />
                          </label>
                          <p className="pl-1">or drag and drop</p>
                        </div>
                        <p className="text-xs text-gray-500">.json up to 10MB</p>
                      </>
                    ) : (
                      <div>
                        <div className="flex items-center justify-center">
                          <svg className="h-6 w-6 text-green-500 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                          </svg>
                          <span className="text-sm font-medium text-gray-900">{uploadedGameFile.name}</span>
                        </div>
                        
                        {uploadedGameData && (
                          <p className="text-xs text-gray-500 mt-1">
                            {uploadedGameData.questions.length} questions loaded
                          </p>
                        )}
                        
                        <button
                          type="button"
                          onClick={clearUploadedFile}
                          className="mt-2 text-xs text-red-600 hover:text-red-800"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                {uploadErrorText && (
                  <p className="mt-1 text-sm text-red-600">{uploadErrorText}</p>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  Upload a .json file containing the complete game data. The file should include questions with text, answers, correct answers, and time limits.
                </p>
              </div>
              
              <div className="mt-6 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setNewGameName('');
                    setUploadedGameFile(null);
                    setUploadedGameData(null);
                    setUploadErrorText('');
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                >
                    Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingGame || (uploadedGameFile && !uploadedGameData)}
                  className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                >
                  {isCreatingGame ? 'Creating...' : 'Create Game'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        
      {/* Delete Game Modal */}
      {showDeleteModal && gameToDelete && (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            {/* Background overlay */}
            <div className="fixed inset-0 transition-opacity" aria-hidden="true">
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            {/* Modal panel */}
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full relative z-50">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="sm:flex sm:items-start">
                  <div className="mt-3 text-center sm:mt-0 sm:text-left">
                    <h3 className="text-lg leading-6 font-medium text-gray-900">Delete Game</h3>
                    <div className="mt-2">
                      <p className="text-sm text-gray-500">
                          Are you sure you want to delete <strong>{gameToDelete.name}</strong>? This action cannot be undone.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  onClick={handleDeleteGame}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-red-600 text-base font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 sm:ml-3 sm:w-auto sm:text-sm"
                >
                    Delete
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteModal(false);
                    setGameToDelete(null);
                  }}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                >
                    Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        
      {/* Game Session Modal */}
      {showSessionModal && sessionGame && (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            {/* Background overlay */}
            <div className="fixed inset-0 transition-opacity" aria-hidden="true">
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            {/* Modal panel */}
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full relative z-50">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="sm:flex sm:items-start">
                  <div className="mt-3 text-center sm:mt-0 sm:text-left w-full">
                    <h3 className="text-lg leading-6 font-medium text-gray-900">Game Session Started</h3>
                    <div className="mt-4">
                      <p className="text-sm text-gray-500 mb-2">
                          Your game {sessionGame.name} is now active! Share the session link with players to join the game.
                      </p>
                      <div className="mt-4 flex items-center justify-between border border-gray-300 rounded p-2">
                        <code className="text-sm bg-gray-100 p-1 rounded">{sessionId}</code>
                        <button
                          onClick={handleCopyLink}
                          className="ml-3 inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-indigo-700 bg-indigo-100 hover:bg-indigo-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                        >
                          {copySuccess ? 'Copied!' : 'Copy Link'}
                        </button>
                      </div>
                      <p className="text-xs text-gray-500 mt-2">
                          When users visit this link, they will see the play screen with the session code already filled in.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  onClick={() => {
                    setShowSessionModal(false);
                    setSessionGame(null);
                    setCopySuccess(false);
                  }}
                  className="inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:ml-3 sm:w-auto sm:text-sm"
                >
                    Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        
      {/* Results Prompt Modal */}
      {showResultsPromptModal && endedSessionId && (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            {/* Background overlay */}
            <div className="fixed inset-0 transition-opacity" aria-hidden="true">
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            {/* Modal panel */}
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full relative z-50">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="sm:flex sm:items-start">
                  <div className="mt-3 text-center sm:mt-0 sm:text-left">
                    <h3 className="text-lg leading-6 font-medium text-gray-900">Game Session Ended</h3>
                    <div className="mt-2">
                      <p className="text-sm text-gray-500">
                          The game session has been stopped and all players were sent to the results screen.
                      </p>
                      <p className="text-sm text-gray-500 mt-2">
                          Would you like to view the results?
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  onClick={() => {
                    setShowResultsPromptModal(false);
                    navigateToResults(endedSessionId);
                  }}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:ml-3 sm:w-auto sm:text-sm"
                >
                    Yes, view results
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowResultsPromptModal(false);
                    setEndedSessionId(null);
                  }}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                >
                    No, thanks
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
  
      {/* Add the Demo Results Modal */}
      {showDemoResultsModal && (
        <div className="fixed z-10 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 transition-opacity" aria-hidden="true">
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen">&#8203;</span>
            <div className="inline-block align-bottom bg-white rounded-lg px-4 pt-5 pb-4 text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full sm:p-6 relative z-50">
              <div>
                <div className="mt-3 text-center sm:mt-5">
                  <h3 className="text-lg leading-6 font-medium text-gray-900">
                      Create Demo Session Results
                  </h3>
                  <div className="mt-4 text-left">
                    <p className="text-sm text-gray-500 mb-4">
                        This will create a demo session with simulated player results to test the results visualization.
                    </p>
                      
                    <div className="mb-4">
                      <label htmlFor="demoNumPlayers" className="block text-sm font-medium text-gray-700">
                          Number of Players
                      </label>
                      <input
                        type="number"
                        name="demoNumPlayers"
                        id="demoNumPlayers"
                        min="1"
                        max="12"
                        value={demoNumPlayers}
                        onChange={(e) => setDemoNumPlayers(Math.min(12, Math.max(1, parseInt(e.target.value) || 1)))}
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                      />
                    </div>
                    <div className="mb-4">
                      <label htmlFor="demoNumQuestions" className="block text-sm font-medium text-gray-700">
                        Number of Questions
                      </label>
                      <input
                        type="number"
                        name="demoNumQuestions"
                        id="demoNumQuestions"
                        min="1"
                        max="10"
                        value={demoNumQuestions}
                        onChange={(e) => setDemoNumQuestions(Math.min(10, Math.max(1, parseInt(e.target.value) || 1)))}
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                      />
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-5 sm:mt-6 sm:grid sm:grid-cols-2 sm:gap-3 sm:grid-flow-row-dense">
                <button
                  type="button"
                  onClick={handleCreateDemoSession}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:col-start-2 sm:text-sm"
                >
                  Create & View Results
                </button>
                <button
                  type="button"
                  onClick={() => setShowDemoResultsModal(false)}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:col-start-1 sm:text-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;