import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { checkGameStatus, getCurrentQuestion, submitAnswer, getCorrectAnswers, getPlayerResults } from '../services/playerService';

const PlayGame = () => {
  const { playerId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [initialLoad, setInitialLoad] = useState(true);
  const [error, setError] = useState(null);
  const [gameStarted, setGameStarted] = useState(false);
  const [question, setQuestion] = useState(null);
  const [questionDetails, setQuestionDetails] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState([]);
  const [timeLeft, setTimeLeft] = useState(null);
  const [showResults, setShowResults] = useState(false);
  const [correctAnswers, setCorrectAnswers] = useState(null);
  const [playerInfo, setPlayerInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [lastRefreshTime, setLastRefreshTime] = useState(Date.now());
  const [connectionIssue, setConnectionIssue] = useState(false);
  const [pollCount, setPollCount] = useState(0);
  const [gameEnded, setGameEnded] = useState(false);
  const [showWaitingScreen, setShowWaitingScreen] = useState(true);
  const [initialSetupComplete, setInitialSetupComplete] = useState(false);

  // Load player info from localStorage
  useEffect(() => {
    try {
      const storedPlayerInfo = localStorage.getItem('playerInfo');
      if (storedPlayerInfo) {
        setPlayerInfo(JSON.parse(storedPlayerInfo));
      }
    } catch (e) {
      console.error('Error loading player info from localStorage:', e);
    }
  }, []);

  // Function to check if the game has started
  const checkIfGameStarted = useCallback(async () => {
    if (!playerId) return false;
    
    try {
      setConnectionIssue(false);
      const response = await checkGameStatus(playerId);
      console.log(`Game status check: started=${response.started}`);
      
      // Check if the game has ended
      if (response.ended === true) {
        console.log("Game has ended, redirecting to results");
        setGameEnded(true);
        navigate(`/play/results/${playerId}`);
        return false;
      }
      
      // Update game started state
      setGameStarted(response.started);
      
      // If the game is not started, make sure we show the waiting screen
      if (!response.started) {
        setShowWaitingScreen(true);
      } else {
        setShowWaitingScreen(false);
      }
      
      return response.started;
    } catch (err) {
      console.error('Error checking game status:', err);
      setConnectionIssue(true);
      
      // Check if this error indicates the game has ended
      if (err.message && (
        err.message.includes("Session no longer active") || 
          err.message.includes("Game has ended") || 
          err.message.includes("Game is not active"))) {
        console.log("Game has ended based on error, redirecting to results");
        setGameEnded(true);
        navigate(`/play/results/${playerId}`);
        return false;
      }
      
      // Don't change the gameStarted state on error to prevent flickering
      return gameStarted; // Return current state
    }
  }, [playerId, gameStarted, navigate]);

  // Function to fetch the current question
  const fetchCurrentQuestion = useCallback(async () => {
    if (!playerId || !gameStarted) return null;
    
    try {
      console.log(`Fetching question for player ${playerId}`);
      const response = await getCurrentQuestion(playerId);
      
      // If we got no response or invalid response, keep the current question
      if (!response) {
        console.log('No valid question data received');
        return null;
      }
      
      console.log('Question data received:', response);
      
      // Update question position/number in sessionStorage
      if (response.position !== undefined) {
        const questionNumber = response.position + 1;
        console.log('Setting question number to:', questionNumber);
        sessionStorage.setItem('currentQuestionNumber', questionNumber);
      } else if (response.question && response.question.position !== undefined) {
        const questionNumber = response.question.position + 1;
        console.log('Setting question number from question object to:', questionNumber);
        sessionStorage.setItem('currentQuestionNumber', questionNumber);
      }
      
      try {
        // Create question details object
        // Handle different response structures that may come from the API
        let questionText = '';
        let questionDuration = 20;
        let questionAnswers = [];
        let questionImage = null;
        let questionType = 'single';
        let questionPosition = response.position;
        
        // Try to extract question data using different possible response structures
        if (response.question) {
          // Structure 1: { question: { text, duration, answers, ... } }
          questionText = response.question.text || 'Question';
          questionDuration = response.question.duration || response.question.timeLimit || 20;
          questionAnswers = response.question.answers || [];
          questionImage = response.question.image || null;
          questionType = response.question.type || 'single';
          questionPosition = response.question.position !== undefined ? response.question.position : questionPosition;
        } else if (response.text) {
          // Structure 2: { text, duration, answers, ... }
          questionText = response.text || 'Question';
          questionDuration = response.duration || response.timeLimit || 20;
          questionAnswers = response.answers || [];
          questionImage = response.image || null;
          questionType = response.type || 'single';
        } else if (typeof response === 'object') {
          // Structure 3: Use any available properties from the response
          questionText = response.text || response.question || response.questionText || 'Question';
          questionDuration = response.duration || response.timeLimit || response.time || 20;
          
          // Try to find answers in the response
          if (Array.isArray(response.answers)) {
            questionAnswers = response.answers;
          } else if (response.options && Array.isArray(response.options)) {
            questionAnswers = response.options;
          } else {
            // Create default answers if none are provided
            questionAnswers = ['Answer 1', 'Answer 2', 'Answer 3', 'Answer 4'];
          }
          
          questionImage = response.image || response.questionImage || null;
          questionType = response.type || response.questionType || 'single';
        }
        
        // Format the answers consistently
        const formattedAnswers = Array.isArray(questionAnswers) 
          ? questionAnswers.map((answer, index) => {
            if (typeof answer === 'string') {
              return { id: index + 1, text: answer };
            } else if (typeof answer === 'object' && answer.text) {
              return { id: index + 1, text: answer.text };
            } else if (typeof answer === 'object' && answer.answer) {
              return { id: index + 1, text: answer.answer };
            } else {
              return { id: index + 1, text: `Answer ${index + 1}` };
            }
          })
          : [
            { id: 1, text: 'Answer 1' },
            { id: 2, text: 'Answer 2' },
            { id: 3, text: 'Answer 3' },
            { id: 4, text: 'Answer 4' },
          ];
        
        // Preserve the position from the original response
        const details = {
          text: questionText,
          duration: questionDuration,
          answers: formattedAnswers,
          image: questionImage,
          type: questionType,
          position: questionPosition
        };
        
        console.log('Processed question details:', details);
        
        // Store the current position for comparison
        const lastPosition = sessionStorage.getItem('lastQuestionPosition');
        const currentPosition = questionPosition !== undefined ? questionPosition.toString() : null;
        
        // Check if position changed
        let positionChanged = false;
        if (currentPosition !== null && lastPosition !== null) {
          positionChanged = currentPosition !== lastPosition;
          console.log(`Position check: last=${lastPosition}, current=${currentPosition}, changed=${positionChanged}`);
        }
        
        // If the position changed, update it in session storage
        if (currentPosition !== null && (lastPosition === null || positionChanged)) {
          console.log(`Updating last question position: ${lastPosition} → ${currentPosition}`);
          sessionStorage.setItem('lastQuestionPosition', currentPosition);
        }
        
        // If the API doesn't provide a timestamp, use the one from the server or create a new one
        // BUT preserve the existing timestamp if we already have a question with the same position
        let questionTimestamp = response.isoTimeLastQuestionStarted || response.timestamp;
        
        // If we have an existing question with the same position, maintain the original timestamp
        // UNLESS the position has changed (new question from admin)
        if (question && 
            question.position === questionPosition && 
            question.isoTimeLastQuestionStarted && 
            !response.isoTimeLastQuestionStarted &&
            !positionChanged) {
          questionTimestamp = question.isoTimeLastQuestionStarted;
          console.log('Preserving existing timestamp for same position question:', questionTimestamp);
        } else if (positionChanged || !questionTimestamp) {
          // Create a new timestamp if position changed or none exists
          questionTimestamp = new Date().toISOString();
          console.log('Creating new timestamp for question due to position change or missing timestamp:', questionTimestamp);
        }
        
        // Create a processed response object that maintains important metadata
        const processedResponse = {
          ...response,
          isoTimeLastQuestionStarted: questionTimestamp,
          position: questionPosition,
          positionChanged: positionChanged, // Add this flag for easier detection
          question: {
            ...response.question,
            ...details
          }
        };
        
        // Update state with the processed question details
        setQuestionDetails(details);
        
        // No longer showing waiting screen once we have a question
        setShowWaitingScreen(false);
        
        // Initialize question number to 1 if it's not already set
        if (!sessionStorage.getItem('currentQuestionNumber')) {
          console.log('Initializing question number to 1');
          sessionStorage.setItem('currentQuestionNumber', '1');
        }
        
        // If this is a page refresh, store the current question's timestamp in session storage
        // to maintain consistency across refreshes
        if (initialLoad && questionTimestamp) {
          console.log('Initial load - storing question timestamp in session storage:', questionTimestamp);
          sessionStorage.setItem('questionTimestamp', questionTimestamp);
        }
        
        return processedResponse;
      } catch (err) {
        console.error('Error parsing question details:', err);
        // Create a fallback question to prevent blank screen
        const fallbackDetails = {
          text: 'Question',
          duration: 20,
          answers: [
            { id: 1, text: 'Answer 1' },
            { id: 2, text: 'Answer 2' },
            { id: 3, text: 'Answer 3' },
            { id: 4, text: 'Answer 4' },
          ],
          image: null,
          type: 'single'
        };
        
        setQuestion(response || {});
        setQuestionDetails(fallbackDetails);
        
        // No longer showing waiting screen once we have a question
        setShowWaitingScreen(false);
        
        return response;
      }
    } catch (err) {
      console.error('Error fetching current question:', err);
      
      // Check if game has ended
      if (err.message && (
        err.message.includes("Session no longer active") || 
          err.message.includes("Game has ended") || 
          err.message.includes("Game is not active"))) {
        setGameEnded(true);
        // Try to fetch player results
        try {
          const results = await getPlayerResults(playerId);
          // Redirect to results page
          navigate(`/play/results/${playerId}`);
          return null;
        } catch (resultErr) {
          console.error('Failed to fetch player results:', resultErr);
        }
      }
      
      // On error, keep the current question to prevent flickering
      return null;
    }
  }, [playerId, gameStarted, navigate, question, initialLoad]);
  
  // Main polling effect for game state
  useEffect(() => {
    let isMounted = true;
    let pollInterval;
    
    const loadGameData = async () => {
      if (!isMounted) return;
      
      // Track polling attempts
      setPollCount(prev => prev + 1);
      
      try {
        if (initialLoad) setLoading(true);
        
        // Record refresh time
        setLastRefreshTime(Date.now());
        
        // Check game status
        const hasStarted = await checkIfGameStarted();
        
        // If game has started, check for questions
        if (hasStarted) {
          // Always check for new questions when the game is active
          try {
            console.log('Polling for question updates...');
            const newQuestion = await fetchCurrentQuestion();
            
            if (newQuestion) {
              // Check if the position has changed (direct flag from fetchCurrentQuestion)
              const positionChanged = newQuestion.positionChanged === true;
              
              // Extract key identification data from questions
              const currentPosition = question?.position || (question?.question?.position);
              const newPosition = newQuestion.position || (newQuestion.question?.position);
              
              const currentTimestamp = question?.isoTimeLastQuestionStarted;
              const newTimestamp = newQuestion.isoTimeLastQuestionStarted;
              
              // Consider a question new if:
              // 1. We don't have a current question, OR
              // 2. The position has changed (admin moved to next question)
              const isNewByPosition = 
                newPosition !== undefined && 
                currentPosition !== undefined && 
                newPosition !== currentPosition;
                
              // For timestamp comparison, be much more strict about what counts as "different"
              // Only consider timestamps different if they're from completely different times
              // (at least 30 seconds apart)
              const isNewByTimestamp = 
                newTimestamp && 
                currentTimestamp && 
                newTimestamp !== currentTimestamp &&
                Math.abs(new Date(newTimestamp) - new Date(currentTimestamp)) > 30000; // 30 second threshold
              
              const isFirstQuestion = !question;
              const isNewQuestion = isFirstQuestion || isNewByPosition || isNewByTimestamp || positionChanged;
              
              // On page refresh, get the stored timestamp and check if this is the same question
              const storedTimestamp = sessionStorage.getItem('questionTimestamp');
              const isPageRefresh = initialLoad && storedTimestamp && 
                newTimestamp && Math.abs(new Date(storedTimestamp) - new Date(newTimestamp)) < 30000;
                
              // Log detailed comparison data for debugging  
              console.log(`Question comparison: 
                Current position=${currentPosition}, New position=${newPosition}
                Current timestamp=${currentTimestamp}
                New timestamp=${newTimestamp}
                Stored timestamp=${storedTimestamp}
                Is new by position: ${isNewByPosition}
                Is new by timestamp: ${isNewByTimestamp}
                Direct position changed flag: ${positionChanged}
                Is first question: ${isFirstQuestion}
                Is page refresh: ${isPageRefresh}
                Final decision: ${isNewQuestion}`);
                              
              // Special case for initial page load/refresh
              if (initialLoad && newQuestion) {
                console.log('Handling initial page load with question data');
                
                // On page refresh, we need to determine if we should restore previous state or treat as new
                if (isPageRefresh) {
                  console.log('This appears to be a page refresh, restoring timer state');
                  
                  // Set question with the stored timestamp to maintain timer consistency
                  const updatedQuestion = {
                    ...newQuestion,
                    isoTimeLastQuestionStarted: storedTimestamp
                  };
                  
                  setQuestion(updatedQuestion);
                  
                  // Mark initial setup complete
                  setInitialSetupComplete(true);
                }
                else {
                  console.log('Initial question load, treating as new');
                  
                  // Reset answer-related states
                  setSubmitted(false);
                  setShowResults(false);
                  setSelectedAnswers([]);
                  setCorrectAnswers(null);
                  
                  // Set the question with the current timestamp
                  setQuestion(newQuestion);
                  
                  // Save timestamp to session storage
                  if (newQuestion.isoTimeLastQuestionStarted) {
                    sessionStorage.setItem('questionTimestamp', newQuestion.isoTimeLastQuestionStarted);
                  }
                  
                  // Mark initial setup complete
                  setInitialSetupComplete(true);
                }
              }
              // If the position has changed or the direct flag indicates change, it's a new question from the admin
              else if (isNewByPosition || positionChanged) {
                console.log('Admin moved to new question, resetting all states');
                
                // First reset all the question-related states to ensure clean slate
                setSubmitted(false);
                setShowResults(false);
                setSelectedAnswers([]);
                setCorrectAnswers(null);
                setTimeLeft(null);
                
                // Force a slight delay before updating question to ensure states are cleared
                setTimeout(() => {
                  if (isMounted) {
                    // Update the question state with the newest timestamp
                    const updatedQuestion = {
                      ...newQuestion,
                      isoTimeLastQuestionStarted: new Date().toISOString() // Force a new timestamp for the timer
                    };
                    
                    // Save the new timestamp to session storage
                    sessionStorage.setItem('questionTimestamp', updatedQuestion.isoTimeLastQuestionStarted);
                    
                    setQuestion(updatedQuestion);
                    
                    // Record the current question number
                    const oldQuestionNumber = parseInt(sessionStorage.getItem('currentQuestionNumber') || '0');
                    const newQuestionNumber = newPosition + 1;
                    console.log(`Updating question number: ${oldQuestionNumber} → ${newQuestionNumber}`);
                    sessionStorage.setItem('currentQuestionNumber', newQuestionNumber.toString());
                  }
                }, 50);
              }
              // First question or new by timestamp while not showing results
              else if ((isFirstQuestion || (isNewByTimestamp && !showResults)) && !initialSetupComplete) {
                console.log('New question detected (first or timestamp changed), updating state');
                
                // Reset answer-related states
                setSubmitted(false);
                setShowResults(false);
                setSelectedAnswers([]);
                setCorrectAnswers(null);
                
                // Update the question state with the newest timestamp
                const updatedQuestion = {
                  ...newQuestion,
                  isoTimeLastQuestionStarted: new Date().toISOString() // Force a new timestamp for the timer
                };
                
                // Save the new timestamp to session storage
                sessionStorage.setItem('questionTimestamp', updatedQuestion.isoTimeLastQuestionStarted);
                
                setQuestion(updatedQuestion);
                
                // Record the current question number before potentially updating it
                const oldQuestionNumber = parseInt(sessionStorage.getItem('currentQuestionNumber') || '0');
                
                // Update the question number based on position or increment
                let newQuestionNumber;
                
                if (newPosition !== undefined) {
                  // Use position + 1 (converting from 0-indexed to 1-indexed)
                  newQuestionNumber = newPosition + 1;
                } else if (isFirstQuestion) {
                  // First question is always #1
                  newQuestionNumber = 1;
                } else {
                  // Increment by exactly 1
                  newQuestionNumber = oldQuestionNumber + 1;
                }
                
                console.log(`Updating question number: ${oldQuestionNumber} → ${newQuestionNumber}`);
                sessionStorage.setItem('currentQuestionNumber', newQuestionNumber.toString());
                
                // Mark initial setup complete
                setInitialSetupComplete(true);
              } 
              // If we have a current question but need to update answer information
              else if (question && submitted && showResults && !correctAnswers) {
                // Just try to fetch correct answers again
                try {
                  console.log('Trying to fetch correct answers again...');
                  const answers = await getCorrectAnswers(playerId);
                  if (answers && (Array.isArray(answers) || typeof answers === 'object')) {
                    console.log('Successfully fetched answers:', answers);
                    
                    // Process the answers consistently
                    const processedAnswers = Array.isArray(answers) ? answers : 
                      (answers.answers ? answers.answers : 
                        (typeof answers === 'object' ? Object.values(answers) : [answers]));
                    
                    if (processedAnswers.length > 0) {
                      setCorrectAnswers(processedAnswers);
                    }
                  }
                } catch (err) {
                  console.error('Error re-fetching correct answers:', err);
                }
              }
              // Since we've now handled the question, mark initial load as complete
              if (initialLoad) {
                setInitialLoad(false);
              }
            } else {
              console.log('No question data received from API');
              if (initialLoad) {
                setInitialLoad(false);
              }
            }
          } catch (questionErr) {
            console.error('Error fetching question:', questionErr);
            if (initialLoad) {
              setInitialLoad(false);
            }
          }
        } else if (!hasStarted && !initialLoad && !gameEnded) {
          // Check if the game has ended completely
          try {
            const results = await getPlayerResults(playerId);
            if (results) {
              setGameEnded(true);
              navigate(`/play/results/${playerId}`);
            }
          } catch (resultErr) {
            // If we get an error fetching results, the game probably hasn't ended yet
            console.log('Game not started and no results yet - still waiting');
            setShowWaitingScreen(true);
          }
        }
        
        if (isMounted) {
          setError(null);
          // Only clear loading on initial load
          if (initialLoad) {
            setLoading(false);
            setInitialLoad(false);
          }
        }
      } catch (err) {
        console.error('Error in loadGameData:', err);
        if (isMounted) {
          setError('Connection issue. Please wait...');
          if (initialLoad) {
            setLoading(false);
            setInitialLoad(false);
          }
        }
      }
    };
    
    // Initial load
    loadGameData();
      
    // Set up polling with dynamic intervals based on game state
    let pollDelay; 
    if (showResults) {
      // Use a moderate polling interval when showing results
      // This ensures we detect admin changes while not refreshing too frequently
      pollDelay = 2000;
    } else if (submitted) {
      // Poll frequently when answer is submitted but results aren't showing yet
      pollDelay = 1000;
    } else if (question && !submitted && !showResults) {
      // Poll less frequently when player is actively answering (2 seconds)
      pollDelay = 2000;
    } else if (connectionIssue) {
      // Back off on connection issues (3 seconds)
      pollDelay = 3000;
    } else {
      // Default polling interval (1 second)
      pollDelay = 1000;
    }
    
    console.log(`Setting polling interval to ${pollDelay}ms based on game state`);
    pollInterval = setInterval(loadGameData, pollDelay);
    
    // Clean up
    return () => {
      isMounted = false;
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }, [checkIfGameStarted, fetchCurrentQuestion, initialLoad, connectionIssue, submitted, showResults, question, gameEnded, playerId, navigate, correctAnswers, initialSetupComplete]);

  // Timer effect for countdown - with additional logging
  useEffect(() => {
    // Don't set up a timer at all if we're already showing results
    if (showResults || !question || !question.isoTimeLastQuestionStarted || !questionDetails) {
      console.log(`Not setting up timer because: showResults=${showResults}, has question=${!!question}, has timestamp=${!!question?.isoTimeLastQuestionStarted}, has details=${!!questionDetails}`);
      return;
    }
    
    // Generate a unique timer key for each question to force timer reset
    const timerKey = `${question.position || 0}-${question.isoTimeLastQuestionStarted}`;
    console.log(`Setting up timer with key: ${timerKey}`);
    
    // Clear any existing timers
    let timerInterval;
    
    // Log that we're setting up a timer for a new question
    console.log('Setting up timer for new question, current states:');
    console.log(`- showResults: ${showResults}`);
    console.log(`- submitted: ${submitted}`);
    console.log(`- question position: ${question.position}`);
    console.log(`- question timestamp: ${question.isoTimeLastQuestionStarted}`);
    
    const questionStartTime = new Date(question.isoTimeLastQuestionStarted).getTime();
    // Ensure we're using the actual duration from the question
    const duration = (questionDetails.duration || 20) * 1000; // convert to milliseconds
    const endTime = questionStartTime + duration;
    
    // Increase safety buffer to account for network latency and server-client time differences
    const safetyBufferMs = 15000; // 15 seconds safety margin (increased from 8)
    const safeSubmissionEndTime = endTime - safetyBufferMs;
    
    console.log(`Timer setup: duration=${questionDetails.duration}s, start=${new Date(questionStartTime).toISOString()}`);
    console.log(`Timer ends at: ${new Date(endTime).toISOString()}, safe submission ends at: ${new Date(safeSubmissionEndTime).toISOString()}`);
    
    const updateTimer = () => {
      const now = new Date().getTime();
      const timeRemaining = Math.max(0, endTime - now);
      const safeTimeRemaining = Math.max(0, safeSubmissionEndTime - now);
      
      // Determine if it's safe to submit based on the safety buffer
      const canSafelySubmit = safeTimeRemaining > 0;
      
      if (timeRemaining <= 0) {
        setTimeLeft(0);
        clearInterval(timerInterval); // Stop the timer when it reaches 0
        // Timer is up, show results
        if (!showResults && !submitted) {
          handleTimerEnd();
        }
      } else {
        setTimeLeft(Math.ceil(timeRemaining / 1000)); // convert to seconds
        
        // If we can't safely submit anymore but the timer is still running,
        // auto-submit the current answer if any is selected
        if (!canSafelySubmit && !submitted && !showResults && selectedAnswers.length > 0) {
          console.log("Auto-submitting answer before time runs out");
          handleSubmitAnswer();
        } 
        // Disable submission when we're past the safe submission time
        else if (!canSafelySubmit && !submitted && !showResults) {
          console.log("Disabled submit button - approaching server timeout");
          if (!error) {
            setError("Submission closed - time is almost up!");
          }
        }
      }
    };
    
    // Initial update
    updateTimer();
    
    // Set up interval
    timerInterval = setInterval(updateTimer, 500); // Update more frequently to avoid lagging
    
    // Clean up
    return () => {
      if (timerInterval) {
        clearInterval(timerInterval);
      }
    };
  }, [question?.position, question?.isoTimeLastQuestionStarted, questionDetails, showResults, submitted, selectedAnswers, error]);

  // Handle timer end
  const handleTimerEnd = async () => {
    if (submitted) return;
    
    // Set these immediately to prevent further interaction
    setTimeLeft(0);
    setShowResults(true);
    
    try {
      // Auto-submit the current selection if any
      if (!submitted && selectedAnswers.length > 0) {
        try {
          // DEBUG: Log question details for debugging
          console.log('DEBUG TIMER - Question details:', questionDetails);
          console.log('DEBUG TIMER - Selected answer IDs:', selectedAnswers);
          
          // Get the answer texts for the selected answers (not indices)
          const answerTexts = selectedAnswers.map(id => {
            const answer = questionDetails.answers.find(a => a.id === id);
            return answer ? answer.text : null;
          }).filter(text => text !== null);
          
          try {
            console.log('Timer ended - Attempting submission with answer texts...');
            // Submit using the answer texts
            const result = await submitAnswer(playerId, { answers: answerTexts });
            if (result.success) {
              console.log('Text submission succeeded!');
            } else if (result.timedOut) {
              console.log("Timer end - Answer period already closed on server");
            } else {
              console.error('Timer end - Submission failed:', result.message);
            }
          } catch (textErr) {
            console.error('Timer end - Text submission failed:', textErr);
            
            // Fallback to index-based submission
            try {
              const answerIndices = selectedAnswers.map(id => {
                const index = questionDetails.answers.findIndex(a => a.id === id);
                console.log('DEBUG TIMER - Found answer index:', index, 'for ID:', id);
                return index;
              }).filter(index => index >= 0);
              
              console.log('Falling back to index submission...');
              const indexResult = await submitAnswer(playerId, { answers: answerIndices }, questionDetails.answers.map(a => a.text));
              if (indexResult.success) {
                console.log('Index fallback submission succeeded!');
              }
            } catch (indexErr) {
              console.error('Timer end - Index submission also failed:', indexErr);
            }
          }
          
          setSubmitted(true);
        } catch (err) {
          console.error('Error on timer end submission:', err);
          setSubmitted(true); // Ensure we still mark as submitted
        }
      } else {
        // No answer selected
        console.log('Timer ended with no answer selected');
        setSubmitted(true); // Mark as submitted even with no selection
      }
      
      // Get the correct answers - multiple retries to ensure we get the data
      let retries = 0;
      const maxRetries = 3;
      const fetchAnswers = async () => {
        try {
          console.log(`Attempt ${retries + 1} to fetch correct answers...`);
          const answers = await getCorrectAnswers(playerId);
          
          console.log('Raw correct answers received:', answers);
          
          if (answers && (Array.isArray(answers) || typeof answers === 'object')) {
            // Process the answers to ensure we have an array
            const processedAnswers = Array.isArray(answers) ? answers : 
              (answers.answers ? answers.answers : 
                (typeof answers === 'object' ? Object.values(answers) : [answers]));
            
            console.log('Processed answers:', processedAnswers);
                     
            if (processedAnswers.length > 0) {
              setCorrectAnswers(processedAnswers);
              return true; // Success
            }
          }
          
          // If we reach here, we need to retry
          return false;
        } catch (err) {
          console.error(`Error getting correct answers (attempt ${retries + 1}):`, err);
          return false;
        }
      };
      
      // Initial attempt
      const success = await fetchAnswers();
      
      // If initial attempt failed, retry with delay
      if (!success && retries < maxRetries) {
        const retryFetch = async () => {
          if (retries >= maxRetries) return;
          
          retries++;
          await new Promise(resolve => setTimeout(resolve, 1000 * retries)); // Increasing delay
          
          const success = await fetchAnswers();
          if (!success && retries < maxRetries) {
            retryFetch(); // Continue retrying
          }
        };
        
        retryFetch();
      }
    } catch (err) {
      console.error('Error in handleTimerEnd:', err);
      // Still try to show answers even if there was an error
      setCorrectAnswers([]);
    }
  };

  // Handle answer selection
  const handleAnswerSelect = (answerId) => {
    // Return immediately if answer selection is not allowed
    if (submitted || submitting || showResults || timeLeft === 0) {
      return;
    }
    
    // Check if it's a single or multiple choice question
    if (questionDetails.type === 'single') {
      setSelectedAnswers([answerId]);
      console.log(`Selected single answer: ${answerId}`);
      
      // Auto-submit the answer immediately after selection
      if (timeLeft > 15) {
        // Use a slight delay to allow state update
        setTimeout(() => {
          // Silently submit but don't change UI state yet
          autoSubmitCurrentAnswer([answerId]);
        }, 100);
      }
    } else {
      // For multiple choice
      let newSelectedAnswers;
      if (selectedAnswers.includes(answerId)) {
        newSelectedAnswers = selectedAnswers.filter(id => id !== answerId);
        setSelectedAnswers(newSelectedAnswers);
        console.log(`Deselected from multiple: ${answerId}, Current: ${newSelectedAnswers}`);
      } else {
        newSelectedAnswers = [...selectedAnswers, answerId];
        setSelectedAnswers(newSelectedAnswers);
        console.log(`Added to multiple: ${answerId}, Current: ${newSelectedAnswers}`);
      }
      
      // Auto-submit new selection for multiple choice
      if (timeLeft > 15) {
        // Use a slight delay to allow state update
        setTimeout(() => {
          // Silently submit but don't change UI state yet
          autoSubmitCurrentAnswer(newSelectedAnswers);
        }, 100);
      }
    }
  };
  
  // Function to automatically submit current answer without changing UI states
  const autoSubmitCurrentAnswer = async (answerIds) => {
    if (!playerId || answerIds.length === 0) return;
    
    try {
      console.log('Auto-submitting current answer selection...');
      
      // Get the actual answer texts
      const answerTexts = answerIds.map(id => {
        const answer = questionDetails.answers.find(a => a.id === id);
        return answer ? answer.text : null;
      }).filter(text => text !== null);
      
      if (answerTexts.length === 0) return;
      
      // Try first with answer texts
      try {
        console.log('Submitting with answer texts:', answerTexts);
        const result = await submitAnswer(playerId, { answers: answerTexts });
        if (result.success) {
          console.log('Auto-submission with texts successful');
          return;
        }
      } catch (textErr) {
        console.log('Auto-submission with texts failed, trying indices...');
      }
      
      // Fallback to indices if text submission fails
      const answerIndices = answerIds.map(id => {
        const index = questionDetails.answers.findIndex(a => a.id === id);
        return index;
      }).filter(index => index >= 0);
      
      if (answerIndices.length === 0) return;
      
      // Submit with indices and provide answer texts as context
      const result = await submitAnswer(
        playerId, 
        { answers: answerIndices }, 
        questionDetails.answers.map(a => a.text)
      );
      
      if (result.success) {
        console.log('Auto-submission with indices successful');
      } else if (result.timedOut) {
        console.log('Auto-submission timed out - answer period already closed');
      } else {
        console.log('Auto-submission failed:', result.message || 'Unknown error');
      }
    } catch (error) {
      // Silently handle errors - don't show to user
      console.log('Auto-submission failed, will retry on next selection');
    }
  };

  // Set up auto-retry for submissions
  useEffect(() => {
    // Only run this if we have a question and selected answers
    if (!question || !questionDetails || selectedAnswers.length === 0) return;
    
    // Create a retry interval
    let retryInterval;
    
    const attemptAutoSubmit = () => {
      if (selectedAnswers.length > 0 && !submitted && !showResults) {
        console.log('Scheduled retry of answer submission...');
        autoSubmitCurrentAnswer(selectedAnswers);
      }
    };
    
    // Try to submit immediately
    attemptAutoSubmit();
    
    // Set up retries every 2 seconds
    retryInterval = setInterval(attemptAutoSubmit, 2000);
    
    // Clean up
    return () => {
      clearInterval(retryInterval);
    };
  }, [question, questionDetails, selectedAnswers]);

  // Update question number whenever the question position changes
  useEffect(() => {
    if (question && question.position !== undefined) {
      const newQuestionNumber = question.position + 1;
      console.log(`Updating question number to ${newQuestionNumber} based on position`);
      sessionStorage.setItem('currentQuestionNumber', newQuestionNumber.toString());
    } else if (question && question.question && question.question.position !== undefined) {
      const newQuestionNumber = question.question.position + 1;
      console.log(`Updating question number to ${newQuestionNumber} based on nested position`);
      sessionStorage.setItem('currentQuestionNumber', newQuestionNumber.toString());
    }
  }, [question?.position, question?.question?.position]);

  // Handle answer submission
  const handleSubmitAnswer = async () => {
    // Immediately check if already submitted to prevent double submissions
    if (submitted || submitting || showResults || timeLeft <= 15 || selectedAnswers.length === 0) {
      if (timeLeft <= 15 && !submitted && !showResults) {
        setError("Time's almost up! Can't submit answer now.");
      }
      if (submitted) {
        setError("You've already submitted your answer for this question.");
      }
      return;
    }
    
    // Immediately mark as submitting and submitted to prevent double clicks
    setSubmitting(true);
    setSubmitted(true); // Mark as submitted right away to block multiple submissions
    setShowResults(true); // Show results immediately, even before server response
    try {
      // DEBUG: Log question details for debugging
      console.log('DEBUG - Question details:', questionDetails);
      console.log('DEBUG - Selected answer IDs:', selectedAnswers);
      
      // Get the answer texts (not indices)
      const answerTexts = selectedAnswers.map(id => {
        const answer = questionDetails.answers.find(a => a.id === id);
        console.log('DEBUG - Found answer:', answer, 'for ID:', id);
        return answer ? answer.text : null;
      }).filter(text => text !== null);
      
      console.log(`Selected answer IDs: ${selectedAnswers}`);
      console.log(`Answer texts: ${answerTexts}`);
      
      if (answerTexts.length === 0) {
        console.error('No valid answer texts found');
        setError("Error: Couldn't process your answer. Please try again.");
        setSubmitting(false);
        return;
      }
      
      // Try submitting with texts first
      let submissionSuccess = false;
      try {
        console.log('Attempting submission with answer texts...');
        const result = await submitAnswer(playerId, { answers: answerTexts });
        
        if (result.success) {
          console.log('Text submission succeeded!');
          submissionSuccess = true;
        } else if (result.timedOut) {
          // This is an expected case when the server has already closed submissions
          console.log("Can't submit - answer period ended on server");
          submissionSuccess = false; // Mark as failed but don't show error to user
        } else {
          setError(`Couldn't submit answer: ${result.message || 'Unknown error'}`);
          submissionSuccess = false;
        }
      } catch (textErr) {
        console.error('DEBUG - Text submission error:', textErr);
        
        // Fallback to index-based submission
        try {
          // Get the answer indices (0-based)
          const answerIndices = selectedAnswers.map(id => {
            const index = questionDetails.answers.findIndex(a => a.id === id);
            console.log('DEBUG - Found answer index:', index, 'for ID:', id);
            return index;
          }).filter(index => index >= 0);
          
          console.log('Falling back to index submission...');
          const indexResult = await submitAnswer(
            playerId, 
            { answers: answerIndices }, 
            questionDetails.answers.map(a => a.text)
          );
          
          if (indexResult.success) {
            console.log('Index fallback submission succeeded!');
            submissionSuccess = true;
          } else if (indexResult.timedOut) {
            console.log("Can't submit with indices either - answer period ended on server");
          } else {
            setError(`Couldn't submit answer: ${indexResult.message || 'Unknown error'}`);
          }
        } catch (indexErr) {
          console.error('DEBUG - Index submission error:', indexErr);
          setError(`Couldn't submit answer: ${indexErr.message}`);
        }
      }
      
      // Get correct answers regardless of submission success
      try {
        const answers = await getCorrectAnswers(playerId);
        console.log('Got correct answers:', answers);
        if (answers && (Array.isArray(answers) || typeof answers === 'object')) {
          // Ensure correctAnswers is always an array
          const processedAnswers = Array.isArray(answers) ? answers : 
            (answers.answers ? answers.answers : 
              (typeof answers === 'object' ? Object.values(answers) : [answers]));
          
          setCorrectAnswers(processedAnswers);
        }
      } catch (answerErr) {
        console.error('Error getting answers after submission:', answerErr);
        // Don't block the UI for this error
      }
      
    } catch (err) {
      console.error('Error preparing submission:', err);
      // Don't show error for expected timing issues
      if (!err.message || !(
        err.message.includes("answer is available") ||
        err.message.includes("Can't answer")
      )) {
        setError(`Error preparing submission: ${err.message}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Format time display
  const formatTime = (seconds) => {
    if (seconds === null || seconds === undefined) return "--:--";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Determine the UI state - with fallbacks to prevent blank screen
  const isWaiting = gameStarted === false || (gameStarted === true && !question);
  const isPlaying = gameStarted === true && question !== null && questionDetails !== null;
  const hasEnded = gameEnded || (gameStarted === false && pollCount > 3 && !isWaiting && !isPlaying);

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center p-4">
      <div className="bg-white p-6 rounded-lg shadow-lg max-w-3xl w-full my-8">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-indigo-600">BigBrain</h1>
          <p className="text-gray-600 mt-2">
            {playerInfo ? `Player: ${playerInfo.playerName}` : 'Game Session'}
          </p>
        </div>
        
        {error && (
          <div className="mb-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
            {error}
          </div>
        )}
        
        {loading && (
          <div className="text-center py-8">
            <div className="animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-3/4 mx-auto mb-2"></div>
              <div className="h-4 bg-gray-200 rounded w-1/2 mx-auto"></div>
            </div>
            <p className="text-gray-500 mt-4">Loading game...</p>
          </div>
        )}
        
        {!loading && showWaitingScreen && (
          <div className="text-center py-8">
            <h2 className="text-2xl font-bold text-indigo-700 mb-4">Welcome to the Lobby!</h2>
            
            <div className="mb-8 p-6 bg-indigo-50 rounded-lg">
              <p className="text-indigo-800 mb-4">
                Get ready for the ultimate brain challenge! The game host will start the session soon.
              </p>
              
              {/* YouTube Video Integration */}
              <div className="mb-6">
                <iframe 
                  width="100%" 
                  height="315" 
                  src="https://www.youtube.com/embed/nAsIaobErCE?autoplay=1&mute=1" 
                  title="BigBrain Lobby Video" 
                  frameBorder="0" 
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                  allowFullScreen
                  className="rounded-lg shadow-md mx-auto max-w-lg"
                ></iframe>
              </div>
              
              <div className="flex justify-center mb-4">
                <div className="relative w-64 h-64">
                  <div className="absolute inset-0 bg-indigo-200 rounded-full animate-ping opacity-25"></div>
                  <div className="relative flex items-center justify-center w-64 h-64 bg-indigo-100 rounded-full">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-32 w-32 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                  </div>
                </div>
              </div>
              
              <div className="text-center">
                <h3 className="text-lg font-semibold text-indigo-700 mb-2">Lobby Tips:</h3>
                <ul className="text-left text-indigo-700 inline-block">
                  <li className="flex items-center mb-2">
                    <svg className="w-5 h-5 mr-2 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Pay attention to the timer for each question
                  </li>
                  <li className="flex items-center mb-2">
                    <svg className="w-5 h-5 mr-2 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Read questions carefully before answering
                  </li>
                  <li className="flex items-center mb-2">
                    <svg className="w-5 h-5 mr-2 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Quick responses earn more points!
                  </li>
                </ul>
              </div>
            </div>
                    
            <div className="text-center">
              <div className="inline-flex items-center px-4 py-2 bg-indigo-100 text-indigo-800 rounded-full">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Waiting for the host to start the game...
              </div>
            </div>
          </div>
        )}
        
        {!loading && question && questionDetails && !gameEnded && (
          <div>
            <div className="mb-6">
              <div className="mb-2 flex justify-between items-center">
                <span className="text-sm font-medium text-gray-600">
                  Question {sessionStorage.getItem('currentQuestionNumber') || '1'}
                </span>
                <div className="flex items-center">
                  <span className="text-sm font-medium text-gray-600 mr-2">
                    Time remaining: 
                  </span>
                  <span className={`text-sm font-bold ${timeLeft && timeLeft < 10 ? 'text-red-600 animate-pulse' : 'text-indigo-600'}`}>
                    {timeLeft !== null ? `${timeLeft} seconds` : "--"}
                  </span>
                </div>
              </div>
              
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-indigo-600 h-2 rounded-full transition-all duration-500" 
                  style={{ 
                    width: `${timeLeft && questionDetails.duration 
                      ? Math.max(0, Math.min(100, (timeLeft / questionDetails.duration * 100))) 
                      : 0}%` 
                  }}
                ></div>
              </div>
            </div>
            
            <div className="mb-8">
              <h2 className="text-xl font-semibold text-gray-900 mb-2">{questionDetails.text}</h2>
              
              {questionDetails.image && (
                <div className="mb-4">
                  <img 
                    src={questionDetails.image} 
                    alt="Question" 
                    className="mx-auto max-h-64 object-contain rounded"
                  />
                </div>
              )}
            </div>
            
            <div className="mb-8">
              <h3 className="text-md font-medium text-gray-700 mb-3">Select your answer:</h3>
              
              <div className="grid grid-cols-1 gap-3">
                {questionDetails.answers.map((answer) => (
                  <button
                    key={answer.id}
                    onClick={() => handleAnswerSelect(answer.id)}
                    disabled={submitted || submitting || showResults || timeLeft === 0}
                    className={`p-4 border rounded-lg transition-colors ${
                      selectedAnswers.includes(answer.id)
                        ? 'bg-indigo-100 border-indigo-500 text-indigo-700'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    } ${
                      (submitted || submitting || showResults || timeLeft === 0) 
                        ? 'opacity-75 cursor-not-allowed pointer-events-none' 
                        : ''
                    } ${
                      showResults && correctAnswers && Array.isArray(correctAnswers) && 
                      (correctAnswers.includes(answer.text) || correctAnswers.some(a => a === answer.text))
                        ? 'bg-green-100 border-green-500 text-green-700'
                        : ''
                    } ${
                      showResults && selectedAnswers.includes(answer.id) && 
                      correctAnswers && Array.isArray(correctAnswers) && 
                      !(correctAnswers.includes(answer.text) || correctAnswers.some(a => a === answer.text))
                        ? 'bg-red-100 border-red-500 text-red-700'
                        : ''
                    }`}
                  >
                    <div className="flex items-center">
                      <span className="flex-grow text-left">{answer.text}</span>
                      
                      {selectedAnswers.includes(answer.id) && !showResults && (
                        <svg className="w-5 h-5 text-indigo-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                      )}
                      
                      {showResults && correctAnswers && Array.isArray(correctAnswers) && 
                      (correctAnswers.includes(answer.text) || correctAnswers.some(a => a === answer.text)) && (
                        <svg className="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                      )}
                      
                      {showResults && selectedAnswers.includes(answer.id) && 
                      correctAnswers && Array.isArray(correctAnswers) && 
                      !(correctAnswers.includes(answer.text) || correctAnswers.some(a => a === answer.text)) && (
                        <svg className="w-5 h-5 text-red-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                        </svg>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            
            {!submitted && !showResults && timeLeft > 0 && (
              <div className="flex justify-center">
                <button
                  onClick={handleSubmitAnswer}
                  disabled={selectedAnswers.length === 0 || submitting || timeLeft <= 15 || submitted}
                  className={`px-6 py-2 rounded-md text-white font-medium ${
                    selectedAnswers.length === 0 || submitting || timeLeft <= 15 || submitted
                      ? 'bg-gray-400 cursor-not-allowed opacity-70'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {submitting ? 'Submitting...' : 'Submit Answer'}
                </button>
              </div>
            )}
            
            {showResults && correctAnswers && Array.isArray(correctAnswers) && (
              <div className="mt-6 bg-gray-50 p-4 rounded-lg border border-gray-200">
                <h3 className="text-lg font-medium text-gray-900 mb-2">Answer</h3>
                <p className="text-gray-600 mb-4">
                  The correct answer{correctAnswers.length > 1 ? 's were' : ' was'}:
                </p>
                <div className="space-y-2">
                  {correctAnswers.map((answer, index) => {
                    // Handle different possible formats of correctAnswers
                    let answerText = answer;
                    
                    // If the answer is an index, try to get the actual text
                    if (typeof answer === 'number' && questionDetails && questionDetails.answers) {
                      const answerObject = questionDetails.answers[answer];
                      if (answerObject) {
                        answerText = answerObject.text || `Answer ${answer + 1}`;
                      }
                    }
                    
                    return (
                      <div key={index} className="p-2 bg-green-50 border border-green-200 rounded text-green-800">
                        {answerText}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-4 text-sm text-gray-500">
                  Waiting for the host to advance to the next question...
                </p>
                <div className="mt-3 flex justify-center">
                  <div className="animate-pulse flex items-center space-x-2">
                    <div className="w-2 h-2 bg-gray-400 rounded-full"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full"></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        
        {hasEnded && (
          <div className="text-center py-8">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Game has ended</h2>
            <p className="text-gray-600 mb-6">
              Thanks for playing! The game session has ended.
            </p>
            <button
              onClick={() => navigate(`/play/results/${playerId}`)}
              className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              View Your Results
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PlayGame; 