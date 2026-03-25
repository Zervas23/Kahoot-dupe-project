import { API_URL } from '../config';

// Join a game session as a player
export const joinSession = async (sessionId, playerName) => {
  console.log(`[joinSession] Player ${playerName} joining session ${sessionId}`);
  try {
    const response = await fetch(`${API_URL}/play/join/${sessionId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: playerName }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || `Failed to join session (${response.status})`);
    }

    const data = await response.json();
    console.log('[joinSession] Successfully joined session:', data);
    return data;
  } catch (error) {
    console.error('[joinSession] Error joining session:', error);
    throw error;
  }
};

// Check if the game has started
export const checkGameStatus = async (playerId) => {
  console.log(`[checkGameStatus] Checking status for player ${playerId}`);
  try {
    const response = await fetch(`${API_URL}/play/${playerId}/status`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    console.log(`[checkGameStatus] Response status: ${response.status}`);

    if (!response.ok) {
      // If we get a 404 or 400, the game might have ended
      if (response.status === 404 || response.status === 400) {
        // Try to get player results to confirm if the game has ended
        try {
          await getPlayerResults(playerId);
          // If we can get results, the game has ended
          console.log('[checkGameStatus] Game has ended (confirmed by results availability)');
          return { started: false, ended: true };
        } catch (resultErr) {
          // If we can't get results, the session might be invalid
          console.log('[checkGameStatus] Session invalid or not found');
          throw new Error('Session not found or invalid');
        }
      }
      
      const errorData = await response.json();
      throw new Error(errorData.error || `Failed to check game status (${response.status})`);
    }

    const data = await response.json();
    console.log('[checkGameStatus] Game status:', data);
    
    // Check for signals that the game has ended
    if (data.error && (
      data.error.includes('Session is not active') || 
      data.error.includes('Game has ended') ||
      data.error.includes('Game is not active')
    )) {
      console.log('[checkGameStatus] Game has ended based on error message');
      return { started: false, ended: true };
    }
    
    return data;
  } catch (error) {
    console.error('[checkGameStatus] Error checking game status:', error);
    
    // If the error message indicates the game has ended
    if (error.message && (
      error.message.includes('Session is not active') || 
      error.message.includes('Game has ended') ||
      error.message.includes('Game is not active')
    )) {
      console.log('[checkGameStatus] Game has ended based on error message');
      return { started: false, ended: true };
    }
    
    throw error;
  }
};

// Get current question details
export const getCurrentQuestion = async (playerId) => {
  console.log(`[getCurrentQuestion] Getting question for player ${playerId}`);
  try {
    const response = await fetch(`${API_URL}/play/${playerId}/question`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    console.log(`[getCurrentQuestion] Response status: ${response.status}`);

    if (!response.ok) {
      // If the response is 404, it's most likely because the game hasn't started
      // or has ended - we'll return null instead of throwing an error
      if (response.status === 404) {
        console.log('[getCurrentQuestion] No question available yet (404)');
        return null;
      }
      
      // Try to get error data from response
      let errorMessage;
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || `Failed to get current question (${response.status})`;
      } catch (e) {
        errorMessage = `Failed to get current question (${response.status})`;
      }
      
      throw new Error(errorMessage);
    }

    // Safe parsing of response
    let responseText = '';
    let data = null;
    
    try {
      responseText = await response.text();
      console.log('[getCurrentQuestion] Raw response:', responseText.substring(0, 200));
      
      // Only try to parse if there's text content
      if (responseText && responseText.trim()) {
        data = JSON.parse(responseText);
      } else {
        console.warn('[getCurrentQuestion] Empty response received');
        return {
          question: {
            text: 'Question',
            duration: 20,
            answers: ['Answer 1', 'Answer 2', 'Answer 3', 'Answer 4'],
            type: 'single',
          },
          isoTimeLastQuestionStarted: new Date().toISOString()
        };
      }
    } catch (e) {
      console.error('[getCurrentQuestion] Error parsing response:', e, 'Raw text:', responseText);
      // Try to recover with partial data if possible
      if (responseText.includes('"question"') || responseText.includes('"text"')) {
        try {
          // Try to extract JSON from potentially malformed response
          const jsonMatch = responseText.match(/\{.*\}/s);
          if (jsonMatch) {
            data = JSON.parse(jsonMatch[0]);
          }
        } catch (innerError) {
          console.error('[getCurrentQuestion] Second parsing attempt failed:', innerError);
        }
      }
      
      // If all parsing attempts fail, return a fallback question
      if (!data) {
        return {
          question: {
            text: 'Question',
            duration: 20,
            answers: ['Answer 1', 'Answer 2', 'Answer 3', 'Answer 4'],
            type: 'single',
          },
          isoTimeLastQuestionStarted: new Date().toISOString()
        };
      }
    }
    
    console.log('[getCurrentQuestion] Parsed question data:', data);
    
    // Process the data to a standardized format
    let processedData = {};
    
    // Extract timestamp information
    const timestamp = data.isoTimeLastQuestionStarted || 
                     data.timestamp || 
                     data.startTime || 
                     new Date().toISOString();
   
    // Extract position information if available
    const position = data.position !== undefined ? data.position : 
      (data.question && data.question.position !== undefined ? data.question.position : undefined);
   
    // Handle various response formats
    if (data.question) {
      // Format 1: { question: {...}, isoTimeLastQuestionStarted: "..." }
      processedData = {
        question: data.question,
        isoTimeLastQuestionStarted: timestamp,
        position: position
      };
    } else if (data.text || data.answers) {
      // Format 2: The response itself is the question
      processedData = {
        question: {
          text: data.text || 'Question',
          duration: data.duration || data.timeLimit || 20,
          answers: data.answers || ['Answer 1', 'Answer 2', 'Answer 3', 'Answer 4'],
          image: data.image || null,
          type: data.type || 'single',
          position: position
        },
        isoTimeLastQuestionStarted: timestamp,
        position: position
      };
    } else {
      // Format 3: Unknown structure, create a default question
      processedData = {
        question: {
          text: 'Question',
          duration: 20,
          answers: ['Answer 1', 'Answer 2', 'Answer 3', 'Answer 4'],
          type: 'single',
          position: position
        },
        isoTimeLastQuestionStarted: timestamp,
        position: position
      };
    }
   
    return processedData;
  } catch (error) {
    console.error('[getCurrentQuestion] Error getting current question:', error);
   
    // For connection errors or unexpected errors, rethrow
    if (error.message.includes('Failed to fetch') || 
       !error.message.includes('Failed to get current question')) {
      throw error;
    }
   
    // Return null for expected errors (game not started, etc.)
    return null;
  }
};

// Submit an answer to the current question
export const submitAnswer = async (playerId, answerData, answerOptions = null) => {
  console.log(`[submitAnswer] Player ${playerId} submitting answer:`, answerData);
 
  try {
    let requestBody = { answers: [] };
   
    // Extract the numeric answers/indices first
    let numericAnswers = [];
    if (Array.isArray(answerData)) {
      numericAnswers = answerData;
    } else if (answerData && typeof answerData === 'object') {
      if ('answers' in answerData) {
        numericAnswers = Array.isArray(answerData.answers) 
          ? answerData.answers 
          : [answerData.answers];
      } else if (Object.keys(answerData).length > 0) {
        numericAnswers = Object.values(answerData);
      }
    } else if (answerData !== undefined && answerData !== null) {
      numericAnswers = [answerData];
    }
   

    if (answerOptions && Array.isArray(answerOptions) && answerOptions.length > 0) {
   
      const areIndices = numericAnswers.every(ans => 
        (typeof ans === 'number' || !isNaN(Number(ans))) && 
       Number(ans) >= 0 && 
       Number(ans) < answerOptions.length
      );
     
      if (areIndices) {
        console.log('[submitAnswer] Converting answer indices to answer texts');
        requestBody.answers = numericAnswers.map(index => answerOptions[Number(index)]);
      } else {
       
        requestBody.answers = numericAnswers;
      }
    } else {
      requestBody.answers = numericAnswers;
    }
   
    console.log(`[submitAnswer] Sending request body:`, JSON.stringify(requestBody));
   
    const response = await fetch(`${API_URL}/play/${playerId}/answer`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
   
    console.log(`[submitAnswer] Response status: ${response.status}`);
   
    // Handle non-200 responses
    if (!response.ok) {
      let errorMessage = `Failed to submit answer (${response.status})`;
     
      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorMessage;
       
        // Special case for timing-related errors
        if (errorMessage.includes("answer is available") || 
           errorMessage.includes("Can't answer")) {
          return { 
            success: false, 
            timedOut: true, 
            message: errorMessage
          };
        }
      } catch (e) {
        // If we can't parse the error JSON, use the status-based message
        if (response.status === 400) {
          return { 
            success: false, 
            timedOut: true, 
            message: "Can't answer question: time limit exceeded"
          };
        }
      }
     
      throw new Error(errorMessage);
    }

    // Success case
    return { success: true };
   
  } catch (error) {
    console.error('[submitAnswer] Error submitting answer:', error);
   
    // Check for timing-related error messages
    if (error.message && (
      error.message.includes("answer is available") ||
     error.message.includes("Can't answer")
    )) {
      return { 
        success: false, 
        timedOut: true, 
        message: error.message 
      };
    }
   
    // For network errors, provide a clear message
    if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
      throw new Error('Network error: Could not connect to the server');
    }
   
    throw error;
  }
};

// Get correct answers after timer is finished
export const getCorrectAnswers = async (playerId) => {
  console.log(`[getCorrectAnswers] Getting correct answers for player ${playerId}`);
  try {
    const response = await fetch(`${API_URL}/play/${playerId}/answer`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      // If 404 or other non-fatal error, return empty array
      if (response.status === 404) {
        console.log('[getCorrectAnswers] No answers available yet (404)');
        return [];
      }
      const errorData = await response.json().catch(() => ({ error: `Status code ${response.status}` }));
      throw new Error(errorData.error || `Failed to get correct answers (${response.status})`);
    }

    let data;
    try {
      // Try to parse JSON response
      const responseText = await response.text();
     
      console.log('[getCorrectAnswers] Raw response text:', responseText); // Debug exact response
     
      if (!responseText || !responseText.trim()) {
        console.warn('[getCorrectAnswers] Empty response received');
        return [];
      }
     
      data = JSON.parse(responseText);
    } catch (parseError) {
      console.error('[getCorrectAnswers] Error parsing response:', parseError);
      return [];
    }

    console.log('[getCorrectAnswers] Correct answers raw data:', data);
    console.log('[getCorrectAnswers] Data type:', typeof data);
   
    // Process the data to ensure we return an array of answer strings
    if (!data) return [];
   
    // Handle different response formats
   
    // 1. If data is already an array, use it directly
    if (Array.isArray(data)) {
      return data;
    }
   
    // 2. Check for common response formats
    if (data.answers && Array.isArray(data.answers)) {
      return data.answers;
    }
   
    if (data.correctAnswers && Array.isArray(data.correctAnswers)) {
      return data.correctAnswers;
    }
   
    // 3. If it's an object, try to extract the answer values
    if (typeof data === 'object') {
      console.log('[getCorrectAnswers] Object keys:', Object.keys(data));
     
      // Check for answers or correctAnswers properties explicitly
      if (data.answers) {
        console.log('[getCorrectAnswers] answers property:', data.answers);
        if (Array.isArray(data.answers)) return data.answers;
        else if (typeof data.answers === 'string') return [data.answers];
      }
     
      if (data.correctAnswers) {
        console.log('[getCorrectAnswers] correctAnswers property:', data.correctAnswers);
        if (Array.isArray(data.correctAnswers)) return data.correctAnswers;
        else if (typeof data.correctAnswers === 'string') return [data.correctAnswers];
      }
     
      // Extract values from the object
      const values = Object.values(data);
     
      // If we have values and they seem to be answers, return them
      if (values.length > 0) {
        // Filter out non-string/number values (like true/false) to get only possible answers
        const possibleAnswers = values.filter(v => 
          typeof v === 'string' || typeof v === 'number');
       
        if (possibleAnswers.length > 0) {
          return possibleAnswers;
        }
      }
    }
   
    // 4. Last resort: if data is a primitive value, wrap it
    if (typeof data === 'string' || typeof data === 'number') {
      return [data];
    }
   
    // If all extraction attempts fail, return empty array
    return [];
  } catch (error) {
    console.error('[getCorrectAnswers] Error getting correct answers:', error);
    // Return empty array on error rather than throwing
    return [];
  }
};

// Pre-populate demo game data for new users to test the results screen
export const generateDemoGameResults = (playerId) => {
  // Create a timestamp for the game start (10 minutes ago)
  const gameStartTime = new Date(Date.now() - 10 * 60 * 1000);
 
  // Sample questions with different types and durations
  const questions = [
    { text: "What is the capital of France?", type: "single", duration: 15 },
    { text: "Select all prime numbers", type: "multiple", duration: 20 },
    { text: "Who painted the Mona Lisa?", type: "single", duration: 10 },
    { text: "Which planets are in our solar system?", type: "multiple", duration: 30 },
    { text: "What year was JavaScript created?", type: "single", duration: 15 }
  ];
 
  // Generate random response times between 1-15 seconds
  const generateResponseTime = (maxTime) => Math.floor(Math.random() * maxTime * 1000);
 
  // Generate simulated answers and times for each question
  const results = questions.map((question, index) => {
    const questionStartTime = new Date(gameStartTime.getTime() + index * 45 * 1000); // 45 seconds between questions
    const responseTime = generateResponseTime(question.duration);
    const answeredAt = new Date(questionStartTime.getTime() + responseTime);
   
    // Randomly determine if answer is correct (70% chance of being correct)
    const correct = Math.random() < 0.7;
   
    return {
      questionText: question.text,
      questionStartedAt: questionStartTime.toISOString(),
      answeredAt: answeredAt.toISOString(),
      correct: correct,
      answers: correct ? ["Correct Answer"] : ["Incorrect Answer"],
      points: correct ? 1 : 0,
      type: question.type
    };
  });
 
  // Save to local storage with the player ID as key
  localStorage.setItem(`demo_results_${playerId}`, JSON.stringify(results));
 
  return results;
};

// Modified getPlayerResults to use demo data when needed
export const getPlayerResults = async (playerId) => {
  console.log(`[getPlayerResults] Getting results for player ${playerId}`);
 
  // Check if we should use demo data for testing
  const useDemoData = localStorage.getItem('use_demo_results') === 'true';
  const demoDataExists = localStorage.getItem(`demo_results_${playerId}`);
 
  if (useDemoData || (demoDataExists && localStorage.getItem('always_use_demo_data') === 'true')) {
    console.log('[getPlayerResults] Using demo data for results');
   
    // Create demo data if it doesn't exist
    if (!demoDataExists) {
      generateDemoGameResults(playerId);
    }
   
    // Return the demo data
    return JSON.parse(localStorage.getItem(`demo_results_${playerId}`));
  }
 
  try {
    const response = await fetch(`${API_URL}/play/${playerId}/results`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    console.log(`[getPlayerResults] Response status: ${response.status}`);

    // First handle error responses
    if (!response.ok) {
      // Handle specific status codes gracefully
      if (response.status === 400 || response.status === 404) {
        console.log(`[getPlayerResults] No results available yet (${response.status})`);
       
        // If we get an error but demo mode is enabled, generate demo results
        if (localStorage.getItem('use_demo_results') === 'true') {
          console.log('[getPlayerResults] Generating demo results');
          return generateDemoGameResults(playerId);
        }
       
        const errorData = await response.json().catch(() => ({ error: 'Session is ongoing, cannot get results yet' }));
        throw new Error(errorData.error || 'Session is ongoing, cannot get results yet');
      }
     
      const errorData = await response.json().catch(() => ({ error: `Status code ${response.status}` }));
      throw new Error(errorData.error || `Failed to get player results (${response.status})`);
    }

    // Process successful responses
    let data;
    try {
      // Get the raw text response first
      const responseText = await response.text();
      console.log('[getPlayerResults] Raw response:', responseText.substring(0, 200) + (responseText.length > 200 ? '...' : ''));
     
      if (!responseText || !responseText.trim()) {
        console.warn('[getPlayerResults] Empty response received');
        throw new Error('No results data available');
      }
      // Try to parse as JSON
      data = JSON.parse(responseText);
      
      // Add player name from localStorage if available
      try {
        const playerInfo = localStorage.getItem('playerInfo');
        if (playerInfo) {
          const { playerName } = JSON.parse(playerInfo);
          if (playerName) {
            // If data is an array, add name to each item
            if (Array.isArray(data)) {
              data = data.map(item => ({ ...item, name: playerName }));
            } 
            // If it's an object, add name to the object
            else if (typeof data === 'object') {
              data.name = playerName;
            }
            console.log('[getPlayerResults] Added player name from localStorage:', playerName);
          }
        }
      } catch (nameErr) {
        console.error('[getPlayerResults] Error adding player name:', nameErr);
      }
          
         
      if (data) {
        // If data is already an array, keep it
        if (Array.isArray(data)) {
          // Good, this is what we want
        } 
        
        else if (data.answers && Array.isArray(data.answers)) {
          data = data.answers;
        }
        // If it's an object with numeric keys, convert to array
        else if (typeof data === 'object') {
          const numericKeys = Object.keys(data).filter(key => !isNaN(key) || key.startsWith('q'));
          if (numericKeys.length > 0) {
            data = numericKeys.map(key => data[key]);
          }
        }
      }
    } catch (parseError) {
      console.error('[getPlayerResults] Error parsing response:', parseError);
      throw new Error('Invalid results data format');
    }
    
    console.log('[getPlayerResults] Processed player results:', data);
    return data;
  } catch (error) {
    console.error('[getPlayerResults] Error getting player results:', error);
        
    // Pass through the specific error
    throw error;
  }
};