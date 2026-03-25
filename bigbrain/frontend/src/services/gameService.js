import { API_URL } from '../config';

// Get all games for the admin
export const fetchGames = async (token) => {
  try {
    const response = await fetch(`${API_URL}/admin/games`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch games');
    }

    return await response.json();
  } catch (error) {
    console.error('Error fetching games:', error);
    throw error;
  }
};

// Create a new game
export const createGame = async (token, name, userEmail) => {
  console.log('Creating game with name:', name, 'for user:', userEmail);
  try {
    // First, get all existing games
    const existingGamesResponse = await fetch(`${API_URL}/admin/games`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });
    
    const existingGamesData = await existingGamesResponse.json();
    const existingGames = existingGamesData.games || [];
    console.log('Existing games before creation:', existingGames);
    
    // Generate a unique ID for the new game
    const newGameId = Date.now();
    
    // Prepare the array of games including existing ones and the new one
    const updatedGames = [
      ...existingGames,
      {
        id: newGameId,
        name: name,
        owner: userEmail,
        questions: []
      }
    ];
    
    console.log('Making API request to:', `${API_URL}/admin/games`);
    console.log('Sending games array:', updatedGames);
    
    // Using PUT method as specified in the swagger docs
    const response = await fetch(`${API_URL}/admin/games`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      // Include ALL games in the request
      body: JSON.stringify({
        games: updatedGames
      }),
    });

    console.log('API response status:', response.status);
    
    // Get the raw text first to check what we're dealing with
    const responseText = await response.text();
    console.log('Raw response:', responseText);
    
    // Check if it looks like HTML
    if (responseText.trim().startsWith('<!DOCTYPE') || responseText.trim().startsWith('<html')) {
      console.error('Server returned HTML instead of JSON:', responseText);
      throw new Error('Server returned an HTML error page instead of JSON. The API endpoint might be incorrect.');
    }
    
    // If not HTML, try to parse as JSON (if not empty)
    let data = {};
    if (responseText.trim()) {
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.error('Failed to parse response as JSON:', e);
        throw new Error(`Invalid JSON response from server: ${responseText.substring(0, 100)}...`);
      }
    }

    if (!response.ok) {
      console.error('Error response:', data);
      throw new Error(data.error || `Failed to create game (${response.status})`);
    }

    console.log('Success response:', data);
    
 
    // get the newly created game
    const gamesResponse = await fetch(`${API_URL}/admin/games`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });
    
    const gamesData = await gamesResponse.json();
    console.log('Games after creation:', gamesData);
    
    // Find the newly created game (the one with the matching name and ID)
    const newGame = gamesData.games.find(game => game.name === name && game.owner === userEmail);
    
    return { gameId: newGame?.id || newGameId };
  } catch (error) {
    console.error('Error creating game:', error);
    throw error;
  }
};

// Get a specific game
export const fetchGame = async (token, gameId) => {
  console.log('[fetchGame] Fetching game with ID:', gameId);
  try {

    //  fetch all games and find the specific one
    const response = await fetch(`${API_URL}/admin/games`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || `Failed to fetch games (${response.status})`);
    }

    const data = await response.json();
    console.log('[fetchGame] All games response:', data);

    // Find the specific game by ID
    const game = data.games.find(g => g.id.toString() === gameId.toString());
    
    if (!game) {
      throw new Error(`Game with ID ${gameId} not found`);
    }
    
    console.log('[fetchGame] Found specific game:', game);
    console.log('[fetchGame] Game questions array:', game.questions ? `${game.questions.length} questions` : 'No questions array');
    
    if (game.questions) {
      game.questions.forEach((q, index) => {
        console.log(`[fetchGame] Question ${index + 1}:`, q.id, q.text, `(${q.answers?.length || 0} answers)`);
      });
    }
    
    return game;
  } catch (error) {
    console.error('[fetchGame] Error fetching game:', error);
    throw error;
  }
};

// Update a game (including adding/removing questions)
export const updateGame = async (token, gameId, updatedGameData) => {
  console.log('[updateGame] Updating game with ID:', gameId);
  console.log('[updateGame] Updated game data:', updatedGameData);
  try {
    // First, get all existing games
    const existingGamesResponse = await fetch(`${API_URL}/admin/games`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });
    
    if (!existingGamesResponse.ok) {
      const errorData = await existingGamesResponse.json();
      throw new Error(errorData.error || `Failed to fetch games (${existingGamesResponse.status})`);
    }
    
    const existingGamesData = await existingGamesResponse.json();
    const existingGames = existingGamesData.games || [];
    console.log('[updateGame] Existing games before update:', existingGames);
    
    // Find the current game in existing games
    const currentGame = existingGames.find(g => g.id.toString() === gameId.toString());
    if (!currentGame) {
      throw new Error(`Game with ID ${gameId} not found in existing games`);
    }
    console.log('[updateGame] Current game before update:', currentGame);
    
    // Make sure questions array exists in both current and updated game data
    const hasQuestions = updatedGameData.questions !== undefined;
    console.log('[updateGame] Updated game has questions:', hasQuestions, updatedGameData.questions?.length || 0);
    
    // Process questions to add correctAnswers array based on the isCorrect property
    let processedQuestions = [];
    if (hasQuestions && updatedGameData.questions) {
      processedQuestions = processQuestionsWithCorrectAnswers(updatedGameData.questions);
      
      // Log processed questions for debugging
      processedQuestions.forEach((q, index) => {
        if (q.correctAnswers) {
          console.log(`[updateGame] Processed question: "${q.text}" with correctAnswers:`, q.correctAnswers);
        }
      });
    }
    
    // Create updated game object with all necessary fields
    // Simplify the structure to match what the server expects - just basic fields
    const updatedGame = {
      id: currentGame.id,
      name: updatedGameData.name || currentGame.name,
      owner: currentGame.owner,
      questions: hasQuestions ? processedQuestions : (currentGame.questions || []),
      thumbnail: updatedGameData.thumbnail || currentGame.thumbnail,
      // Only include essential fields to avoid any incompatibilities
    };
    
    // Log each question for debugging
    console.log('[updateGame] Questions in updated game:');
    if (updatedGame.questions && updatedGame.questions.length > 0) {
      updatedGame.questions.forEach((q, index) => {
        console.log(`[updateGame] Question ${index + 1}:`, q.id, q.text, `(${q.answers?.length || 0} answers)`);
        if (q.correctAnswers) {
          console.log(`[updateGame] Question ${index + 1} correctAnswers:`, q.correctAnswers);
        }
      });
    } else {
      console.log('[updateGame] No questions found in updated game object');
    }
    
    console.log('[updateGame] Final updated game object:', updatedGame);
    
    // Create updated games array with the modified game
    const updatedGames = existingGames.map(game => {
      if (game.id.toString() === gameId.toString()) {
        return updatedGame;
      }
      return game;
    });
    
    console.log('[updateGame] Updated games array (sample):', updatedGames.length, 'games');
    
    // Send PUT request with all games including the updated one
    const response = await fetch(`${API_URL}/admin/games`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ games: updatedGames }),
    });

    console.log('[updateGame] Update API response status:', response.status);
    
    // Get the raw text first to check what we're dealing with
    const responseText = await response.text();
    console.log('[updateGame] Raw response:', responseText);
    
    // Check if it looks like HTML
    if (responseText.trim().startsWith('<!DOCTYPE') || responseText.trim().startsWith('<html')) {
      console.error('[updateGame] Server returned HTML instead of JSON:', responseText);
      throw new Error('Server returned an HTML error page instead of JSON. The API endpoint might be incorrect.');
    }
    
    // If not HTML, try to parse as JSON (if not empty)
    let data = {};
    if (responseText.trim()) {
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.error('[updateGame] Failed to parse response as JSON:', e);
        throw new Error(`Invalid JSON response from server: ${responseText.substring(0, 100)}...`);
      }
    }

    if (!response.ok) {
      console.error('[updateGame] Error response:', data);
      throw new Error(data.error || `Failed to update game (${response.status})`);
    }

    console.log('[updateGame] Game updated successfully');
    
    // Verify the update by fetching the game again
    const verifyResponse = await fetch(`${API_URL}/admin/games`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });
    
    const verifyData = await verifyResponse.json();
    const verifiedGame = verifyData.games.find(g => g.id.toString() === gameId.toString());
    console.log('[updateGame] Verified game after update:', verifiedGame);
    
    // Return the updated game
    return { success: true, game: verifiedGame };
  } catch (error) {
    console.error('[updateGame] Error updating game:', error);
    throw error;
  }
};

// Delete a game
export const deleteGame = async (token, gameId) => {
  console.log('Attempting to delete game with ID:', gameId);
  try {
    // First, get all existing games
    const existingGamesResponse = await fetch(`${API_URL}/admin/games`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });
    
    const existingGamesData = await existingGamesResponse.json();
    const existingGames = existingGamesData.games || [];
    console.log('Existing games before deletion:', existingGames);
    
    // Remove the game to delete
    const updatedGames = existingGames.filter(game => game.id !== gameId);
    console.log('Updated games after filtering:', updatedGames);
    
    // Send PUT request with updated games list (without the deleted game)
    const response = await fetch(`${API_URL}/admin/games`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ games: updatedGames }),
    });

    console.log('Delete API response status:', response.status);
    
    if (!response.ok) {
      const errorData = await response.json();
      console.error('Error response:', errorData);
      throw new Error(errorData.error || `Failed to delete game (${response.status})`);
    }

    console.log('Game deleted successfully');
    return true;
  } catch (error) {
    console.error('Error deleting game:', error);
    throw error;
  }
}; 

// Start a game session
export const startGameSession = async (token, gameId) => {
  console.log('[startGameSession] Starting session for game with ID:', gameId);
  try {
    // First, check if any game is already active
    const allGamesResponse = await fetchGames(token);
    const activeGame = allGamesResponse.games.find(game => game.active !== null && game.id !== gameId);
    
    // If there's another active game, end its session first
    if (activeGame) {
      console.log('[startGameSession] Another game is active, stopping it first:', activeGame.id);
      await endGameSession(token, activeGame.id);
    }
    
    // Now start the new session
    const response = await fetch(`${API_URL}/admin/game/${gameId}/mutate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ mutationType: 'START' }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || `Failed to start game session (${response.status})`);
    }

    const data = await response.json();
    console.log('[startGameSession] Game session started successfully:', data);
    
    // Get the updated game details to retrieve the session ID
    const gameResponse = await fetchGame(token, gameId);
    return { success: true, sessionId: gameResponse.active };
  } catch (error) {
    console.error('[startGameSession] Error starting game session:', error);
    throw error;
  }
};

// End a game session
export const endGameSession = async (token, gameId) => {
  console.log('[endGameSession] Ending session for game with ID:', gameId);
  
  if (!gameId) {
    console.error('[endGameSession] No gameId provided');
    throw new Error('Game ID is required to end the session');
  }
  
  try {
    // Ensure gameId is properly formatted
    const formattedGameId = typeof gameId === 'string' && !isNaN(gameId) ? parseInt(gameId, 10) : gameId;
    console.log('[endGameSession] Using formatted game ID:', formattedGameId);
    
    const response = await fetch(`${API_URL}/admin/game/${formattedGameId}/mutate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ mutationType: 'END' }),
    });

    console.log('[endGameSession] Response status:', response.status);
    
    // Get raw text first to better diagnose issues
    const responseText = await response.text();
    console.log('[endGameSession] Raw response:', responseText);
    
    // Try to parse the response as JSON
    let data;
    try {
      data = responseText && responseText.trim() ? JSON.parse(responseText) : { success: true };
    } catch (e) {
      console.error('[endGameSession] Failed to parse response as JSON:', e);
      throw new Error(`Invalid response from server: ${responseText.substring(0, 100)}`);
    }

    if (!response.ok) {
      console.error('[endGameSession] Error response:', data);
      throw new Error(data.error || `Failed to end game session (${response.status})`);
    }

    console.log('[endGameSession] Game session ended successfully:', data);
    
    // Even if the API returns an empty response, we want to ensure we return { success: true }
    return { success: true, ...(data || {}) };
  } catch (error) {
    console.error('[endGameSession] Error ending game session:', error);
    throw error;
  }
};

// Advance to the next question in a game session
export const advanceGameSession = async (token, gameId) => {
  console.log('[advanceGameSession] Advancing session for game with ID:', gameId);
  
  if (!gameId) {
    console.error('[advanceGameSession] No gameId provided');
    throw new Error('Game ID is required to advance the session');
  }
  
  try {
    // Ensure gameId is properly formatted
    const formattedGameId = typeof gameId === 'string' && !isNaN(gameId) ? parseInt(gameId, 10) : gameId;
    console.log('[advanceGameSession] Using formatted game ID:', formattedGameId);
    
    const response = await fetch(`${API_URL}/admin/game/${formattedGameId}/mutate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ mutationType: 'ADVANCE' }),
    });

    console.log('[advanceGameSession] Response status:', response.status);
    
    // Get raw text first to better diagnose issues
    const responseText = await response.text();
    console.log('[advanceGameSession] Raw response:', responseText);
    
    // Try to parse the response as JSON
    let data;
    try {
      data = JSON.parse(responseText);
    } catch (e) {
      console.error('[advanceGameSession] Failed to parse response as JSON:', e);
      throw new Error(`Invalid response from server: ${responseText.substring(0, 100)}`);
    }

    if (!response.ok) {
      console.error('[advanceGameSession] Error response:', data);
      throw new Error(data.error || `Failed to advance game session (${response.status})`);
    }

    console.log('[advanceGameSession] Game session advanced successfully:', data);
    return { 
      success: true,
      position: data.data?.position 
    };
  } catch (error) {
    console.error('[advanceGameSession] Error advancing game session:', error);
    throw error;
  }
};

// Generate demo session results for testing the admin results view
export const generateDemoSessionResults = (sessionId, numPlayers = 5, numQuestions = 5) => {
  console.log('[generateDemoSessionResults] Creating demo results for session', sessionId);
  
  // Generate player names
  const playerNames = [
    'Alex Smith', 'Jordan Taylor', 'Casey Jones', 'Morgan Freeman', 
    'Riley Johnson', 'Sam Wilson', 'Jamie Lee', 'Taylor Swift',
    'Charlie Brown', 'Quinn Martin', 'Blake Miller', 'Jordan Patel'
  ];
  
  // Randomly select unique player names
  const selectedPlayers = [];
  while (selectedPlayers.length < numPlayers && playerNames.length > 0) {
    const randomIndex = Math.floor(Math.random() * playerNames.length);
    selectedPlayers.push(playerNames.splice(randomIndex, 1)[0]);
  }
  
  // Generate sample questions
  const questions = [
    "What is the capital of France?",
    "Which of these are primary colors?",
    "Who wrote 'Romeo and Juliet'?",
    "What's the chemical symbol for water?",
    "In what year did World War II end?",
    "What's the largest planet in our solar system?",
    "What is the square root of 64?",
    "Which element has the symbol 'O'?",
    "How many continents are there?",
    "Who painted the Mona Lisa?"
  ].slice(0, numQuestions);
  
  // Create a timestamp for the game start (30 minutes ago)
  const gameStartTime = new Date(Date.now() - 30 * 60 * 1000);
  
  // Generate player results
  const results = selectedPlayers.map((playerName, playerIndex) => {
    // Generate answers for each question
    const answers = questions.map((question, questionIndex) => {
      const questionStartTime = new Date(gameStartTime.getTime() + questionIndex * 45 * 1000); // 45 seconds between questions
      
      // Different correctness probability for different players (better players are more likely to be correct)
      const correctnessProbability = 0.9 - (playerIndex * 0.1);
      const isCorrect = Math.random() < correctnessProbability;
      
      // Generate random response time (3-20 seconds) - better players answer faster
      const baseTime = 3 + (playerIndex * 2); // Base time increases with player index
      const randomTime = Math.random() * 10; // Random component
      const responseTimeSeconds = Math.min(baseTime + randomTime, 20);
      
      const answeredAt = new Date(questionStartTime.getTime() + responseTimeSeconds * 1000);
      
      return {
        questionId: `q${questionIndex + 1}`,
        questionStartedAt: questionStartTime.toISOString(),
        answeredAt: answeredAt.toISOString(),
        answers: isCorrect ? ["Correct Answer"] : ["Incorrect Answer"],
        correct: isCorrect
      };
    });
    
    return {
      name: playerName,
      playerId: `demo-player-${playerIndex}-${Date.now()}`,
      answers: answers
    };
  });
  
  // Store in localStorage for persistence
  localStorage.setItem(`demo_session_results_${sessionId}`, JSON.stringify(results));
  console.log('[generateDemoSessionResults] Created demo results:', results);
  
  return results;
};

// Modified getSessionResults to use demo data when needed
export const getSessionResults = async (token, sessionId) => {
  console.log('[getSessionResults] Getting results for session ID:', sessionId);
  
  // Check if we should use demo data
  const useDemoData = localStorage.getItem('use_demo_results') === 'true';
  const demoDataExists = localStorage.getItem(`demo_session_results_${sessionId}`);
  
  if (useDemoData || sessionId.startsWith('demo-') || (demoDataExists && localStorage.getItem('always_use_demo_data') === 'true')) {
    console.log('[getSessionResults] Using demo data for session results');
    
    // Create demo data if it doesn't exist
    if (!demoDataExists) {
      generateDemoSessionResults(sessionId);
    }
    
    // Return the demo data
    return JSON.parse(localStorage.getItem(`demo_session_results_${sessionId}`));
  }
  
  try {
    const response = await fetch(`${API_URL}/admin/session/${sessionId}/results`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      
      // If we get an error but demo mode is enabled, generate demo results
      if (localStorage.getItem('use_demo_results') === 'true') {
        console.log('[getSessionResults] API error, generating demo results instead');
        return generateDemoSessionResults(sessionId);
      }
      
      throw new Error(errorData.error || `Failed to get session results (${response.status})`);
    }

    const data = await response.json();
    console.log('[getSessionResults] Session results retrieved successfully:', data);
    return data;
  } catch (error) {
    console.error('[getSessionResults] Error getting session results:', error);
    
    // If demo mode is enabled, return demo data on error
    if (localStorage.getItem('use_demo_results') === 'true') {
      console.log('[getSessionResults] API error, returning demo results');
      return generateDemoSessionResults(sessionId);
    }
    
    throw error;
  }
};

// Modified getSessionStatus to support demo sessions
export const getSessionStatus = async (token, sessionId) => {
  console.log('[getSessionStatus] Getting status for session ID:', sessionId);
  
  // Check if we should use demo data
  const useDemoData = localStorage.getItem('use_demo_results') === 'true';
  
  if (useDemoData || sessionId.startsWith('demo-')) {
    console.log('[getSessionStatus] Using demo data for session status');
    
    // Create a fake status for the demo session
    return {
      active: true,
      position: 5, // Last question position (0-indexed)
      questions: 5, // Total number of questions
      started: true,
      answerAvailable: true,
      isoTimeLastQuestionStarted: new Date(Date.now() - 5 * 60 * 1000).toISOString()
    };
  }
  
  try {
    const response = await fetch(`${API_URL}/admin/session/${sessionId}/status`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      
      // If we get an error but demo mode is enabled, return demo status
      if (localStorage.getItem('use_demo_results') === 'true') {
        console.log('[getSessionStatus] API error, returning demo status');
        return {
          active: true,
          position: 5,
          questions: 5,
          started: true,
          answerAvailable: true,
          isoTimeLastQuestionStarted: new Date(Date.now() - 5 * 60 * 1000).toISOString()
        };
      }
      
      throw new Error(errorData.error || `Failed to get session status (${response.status})`);
    }

    const data = await response.json();
    console.log('[getSessionStatus] Session status retrieved successfully:', data);
    return data;
  } catch (error) {
    console.error('[getSessionStatus] Error getting session status:', error);
    
    // If demo mode is enabled, return demo status on error
    if (localStorage.getItem('use_demo_results') === 'true') {
      return {
        active: true,
        position: 5,
        questions: 5,
        started: true,
        answerAvailable: true,
        isoTimeLastQuestionStarted: new Date(Date.now() - 5 * 60 * 1000).toISOString()
      };
    }
    
    throw error;
  }
};

// Generate the play URL for a session
export const getPlayUrl = (sessionId) => {
  // This should point to your frontend's play route
  return `${window.location.origin}/play/${sessionId}`;
};

// Helper function to process questions and add correctAnswers
const processQuestionsWithCorrectAnswers = (questions) => {
  if (!questions || !Array.isArray(questions)) return [];
  
  return questions.map(question => {
    // Clone the question to avoid modifying the original
    const processedQuestion = { ...question };
    
    // If the question has answers, process them to add correctAnswers
    if (processedQuestion.answers && Array.isArray(processedQuestion.answers)) {
      // Extract texts of correct answers
      const correctAnswers = processedQuestion.answers
        .filter(answer => answer.isCorrect)
        .map(answer => answer.text);
      
      // Add correctAnswers array to the question
      processedQuestion.correctAnswers = correctAnswers;
    }
    
    return processedQuestion;
  });
}; 