import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSessionStatus, advanceGameSession, endGameSession, fetchGames, getSessionResults } from '../services/gameService';

const SessionControl = () => {
  const { sessionId } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();
  const [sessionStatus, setSessionStatus] = useState(null);
  const [gameId, setGameId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [showResultsPrompt, setShowResultsPrompt] = useState(false);
  const [sessionResults, setSessionResults] = useState(null);

  console.log('SessionControl component initializing with sessionId:', sessionId);

  // Find the game ID associated with this session when component mounts
  useEffect(() => {
    const findGameIdForSession = async () => {
      try {
        const gamesResponse = await fetchGames(token);
        const games = gamesResponse.games;
        
        // Look for a game with this session ID as active
        const activeGame = games.find(game => game.active === parseInt(sessionId) || game.active === sessionId);
        
        if (activeGame) {
          console.log('Found game ID for session:', activeGame.id);
          setGameId(activeGame.id);
        } else {
          // Check if this is in old sessions
          for (const game of games) {
            if (game.oldSessions && game.oldSessions.includes(parseInt(sessionId))) {
              console.log('Found game ID in old sessions:', game.id);
              setGameId(game.id);
              break;
            }
          }
          
          if (!gameId) {
            console.error('Could not find game ID for session:', sessionId);
            setError('Could not find game associated with this session. Please return to dashboard.');
          }
        }
      } catch (err) {
        console.error('Error finding game ID for session:', err);
        setError('Failed to find game associated with this session');
      }
    };
    
    findGameIdForSession();
  }, [token, sessionId]);

  // Fetch session status on mount and periodically
  useEffect(() => {
    const fetchSessionStatus = async () => {
      try {
        setLoading(true);
        const data = await getSessionStatus(token, sessionId);
        console.log('Session status:', data);
        setSessionStatus(data.results);
        
        // If session is not active (has ended), fetch results
        if (data.results && !data.results.active) {
          try {
            const resultsData = await getSessionResults(token, sessionId);
            setSessionResults(resultsData);
          } catch (resultErr) {
            console.error('Error fetching session results:', resultErr);
          }
        }
        
        setError(null);
      } catch (err) {
        console.error('Error loading session status:', err);
        setError('Failed to load session status. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    // Initial fetch
    fetchSessionStatus();

    // Set up periodic refresh - increased frequency for more responsive updates
    const interval = setInterval(fetchSessionStatus, 2000);

    // Clean up on unmount
    return () => clearInterval(interval);
  }, [token, sessionId]);

  // Set up countdown timer when question starts
  useEffect(() => {
    console.log('Setting up countdown timer, session status changed', 
      sessionStatus?.isoTimeLastQuestionStarted, 
      sessionStatus?.position);
    
    if (!sessionStatus || !sessionStatus.isoTimeLastQuestionStarted) {
      console.log('No timestamp for question start');
      setCountdown(null);
      return;
    }

    const questionDuration = sessionStatus.questions?.[sessionStatus.position]?.duration || 0;
    if (!questionDuration) {
      console.log('No question duration available');
      setCountdown(null);
      return;
    }

    const startTime = new Date(sessionStatus.isoTimeLastQuestionStarted).getTime();
    const endTime = startTime + (questionDuration * 1000);
    console.log('Question timing:', {
      startTime: new Date(startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
      duration: questionDuration
    });

    const updateCountdown = () => {
      const now = new Date().getTime();
      const timeLeft = endTime - now;
      
      if (timeLeft <= 0) {
        console.log('Timer ended');
        setCountdown(0);
        return;
      }

      const secondsLeft = Math.ceil(timeLeft / 1000);
      console.log('Timer update:', secondsLeft);
      setCountdown(secondsLeft);
    };

    // Initial update
    updateCountdown();

    // Set up timer with more frequent updates for smoother countdown
    const timer = setInterval(updateCountdown, 500);

    // Clean up
    return () => clearInterval(timer);
  }, [sessionStatus?.position, sessionStatus?.isoTimeLastQuestionStarted, sessionStatus?.questions]);

  // Handle advancing to next question
  const handleAdvance = async () => {
    console.log('Advance button clicked, gameId:', gameId, 'sessionStatus:', !!sessionStatus);
    
    if (!gameId) {
      setError('Game ID not found. Cannot advance to next question.');
      return;
    }
    
    if (isAdvancing) {
      console.log('Already processing advance request');
      return;
    }

    try {
      setIsAdvancing(true);
      setError(null);
      
      console.log('Advancing game session for gameId:', gameId);
      const result = await advanceGameSession(token, gameId);
      console.log('Advance game result:', result);
      
      // Immediately reset the countdown for a cleaner UI transition
      setCountdown(null);
      
      // Refresh session status
      const updatedStatus = await getSessionStatus(token, sessionId);
      setSessionStatus(updatedStatus.results);

    } catch (err) {
      console.error('Error advancing session:', err);
      setError(`Failed to advance to next question: ${err.message}`);
    } finally {
      setIsAdvancing(false);
    }
  };

  // Handle stopping the session
  const handleStopSession = async () => {
    console.log('Stop session button clicked, gameId:', gameId, 'sessionStatus:', !!sessionStatus);
    
    if (!gameId) {
      setError('Game ID not found. Cannot stop the session.');
      return;
    }
    
    if (isStopping) {
      console.log('Already processing stop request');
      return;
    }

    try {
      setIsStopping(true);
      setError(null);
      
      console.log('Stopping game session for gameId:', gameId);
      const result = await endGameSession(token, gameId);
      console.log('Stop game result:', result);
      
      if (result.success) {
        // Fetch results after stopping the session
        try {
          const resultsData = await getSessionResults(token, sessionId);
          setSessionResults(resultsData);
          
          // Show the results prompt
          setShowResultsPrompt(true);
          
          // Refresh session status to reflect that it's ended
          const updatedStatus = await getSessionStatus(token, sessionId);
          setSessionStatus(updatedStatus.results);
        } catch (resultErr) {
          console.error('Error fetching session results:', resultErr);
        }
      } else {
        setError('Failed to stop the session. Please try again.');
      }
    } catch (err) {
      console.error('Error stopping session:', err);
      setError(`Failed to stop the session: ${err.message}`);
    } finally {
      setIsStopping(false);
    }
  };

  // Handle view results
  const handleViewResults = () => {
    navigate(`/results/${sessionId}`);
  };

  // Format time display
  const formatTime = (seconds) => {
    if (seconds === null) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Calculate total score for each player
  const calculatePlayerScore = (playerAnswers) => {
    if (!playerAnswers || !playerAnswers.answers) return 0;
    
    return playerAnswers.answers.reduce((total, answer) => {
      return total + (answer.correct ? 1 : 0);
    }, 0);
  };

  // Calculate average response time for each player
  const calculateAverageTime = (playerAnswers) => {
    if (!playerAnswers || !playerAnswers.answers || !playerAnswers.answers.length) return 0;
    
    let totalTime = 0;
    let count = 0;
    
    playerAnswers.answers.forEach(answer => {
      if (answer && answer.answeredAt && answer.questionStartedAt) {
        try {
          const answerTime = new Date(answer.answeredAt) - new Date(answer.questionStartedAt);
          if (answerTime > 0) {
            totalTime += answerTime;
            count++;
          }
        } catch (err) {
          console.error('Error calculating answer time:', err);
        }
      }
    });
    
    return count > 0 ? (totalTime / count / 1000).toFixed(2) : 0; // Convert to seconds
  };

  // Prepare data for question correctness chart (percentages)
  const prepareQuestionCorrectnessData = () => {
    if (!sessionResults || !sessionResults.length) return null;

    // Get the total number of questions
    const questionCount = sessionResults.length > 0 && sessionResults[0].answers ? 
      sessionResults[0].answers.length : 0;
    
    if (questionCount === 0) return null;

    // Initialize arrays for counting
    const correctCounts = Array(questionCount).fill(0);
    const totalCounts = Array(questionCount).fill(0);

    // Count correct answers for each question
    sessionResults.forEach(player => {
      if (player.answers) {
        player.answers.forEach((answer, index) => {
          totalCounts[index]++;
          if (answer.correct) {
            correctCounts[index]++;
          }
        });
      }
    });

    // Calculate percentages for each question
    return correctCounts.map((correct, idx) => 
      totalCounts[idx] > 0 ? Math.round((correct / totalCounts[idx]) * 100) : 0
    );
  };

  // Get top 5 players
  const getTopPlayers = () => {
    if (!sessionResults || !sessionResults.length) return [];
    
    // Sort players by score (highest first)
    return [...sessionResults].sort((a, b) => {
      const scoreA = calculatePlayerScore(a);
      const scoreB = calculatePlayerScore(b);
      
      if (scoreB !== scoreA) {
        return scoreB - scoreA; // Sort by score first
      }
      
      // If scores are equal, sort by average time (faster first)
      const timeA = calculateAverageTime(a);
      const timeB = calculateAverageTime(b);
      return timeA - timeB;
    }).slice(0, 5); // Get top 5
  };

  // Calculate average response time for each question
  const calculateAverageResponseTimes = () => {
    if (!sessionResults || !sessionResults.length) return null;

    const questionCount = sessionResults[0].answers ? sessionResults[0].answers.length : 0;
    if (questionCount === 0) return null;

    const timeSums = Array(questionCount).fill(0);
    const counts = Array(questionCount).fill(0);

    // Sum response times for each question
    sessionResults.forEach(player => {
      if (player.answers) {
        player.answers.forEach((answer, index) => {
          if (answer.answeredAt && answer.questionStartedAt) {
            try {
              const responseTime = (new Date(answer.answeredAt) - new Date(answer.questionStartedAt)) / 1000;
              if (responseTime > 0) {
                timeSums[index] += responseTime;
                counts[index]++;
              }
            } catch (err) {
              console.error('Error calculating response time for charts:', err);
            }
          }
        });
      }
    });

    // Calculate average times
    return timeSums.map((sum, i) => 
      counts[i] ? parseFloat((sum / counts[i]).toFixed(2)) : 0
    );
  };

  const currentQuestion = sessionStatus?.questions?.[sessionStatus?.position];
  const isLastQuestion = sessionStatus?.position === (sessionStatus?.questions?.length - 1);
  const hasStarted = sessionStatus?.position !== undefined && sessionStatus.position >= 0;
  const questionEndTime = sessionStatus?.isoTimeLastQuestionStarted 
    ? new Date(new Date(sessionStatus.isoTimeLastQuestionStarted).getTime() + ((currentQuestion?.duration || 0) * 1000))
    : null;
  const isQuestionActive = questionEndTime ? new Date() < questionEndTime : false;

  // Prepare data for the UI
  const topPlayers = sessionResults ? getTopPlayers() : [];
  const questionCorrectPercentages = prepareQuestionCorrectnessData();
  const averageResponseTimes = calculateAverageResponseTimes();

  return (
    <div className="min-h-screen bg-gray-100 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Session Control</h1>
          <div className="flex space-x-2">
            <Link
              to="/dashboard"
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-gray-700 bg-gray-200 hover:bg-gray-300"
            >
              Dashboard
            </Link>
            {sessionId && (
              <Link
                to={`/results/${sessionId}`}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-indigo-700 bg-indigo-100 hover:bg-indigo-200"
              >
                View Results
              </Link>
            )}
          </div>
        </div>
        
        {error && (
          <div className="mb-6 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
            {error}
          </div>
        )}
        
        {loading && !sessionStatus ? (
          <div className="flex justify-center py-8">
            <p className="text-gray-500">Loading session data...</p>
          </div>
        ) : (
          <>
            {/* Session Details Card */}
            <div className="bg-white shadow overflow-hidden sm:rounded-lg mb-6">
              <div className="px-4 py-5 sm:px-6 bg-indigo-50">
                <h2 className="text-lg font-medium text-indigo-900">Session #{sessionId}</h2>
                <p className="mt-1 text-sm text-indigo-500">
                  {sessionStatus?.active 
                    ? 'Active Session' 
                    : 'Session Ended'}
                </p>
              </div>
              <div className="border-t border-gray-200 px-4 py-5 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-md font-medium text-gray-900 mb-2">Session Status</h3>
                    <ul className="text-sm text-gray-600 space-y-2">
                      <li>
                        <span className="font-medium">Status:</span>{' '}
                        {sessionStatus?.active 
                          ? <span className="text-green-600 font-semibold">Active</span> 
                          : <span className="text-red-600 font-semibold">Ended</span>}
                      </li>
                      <li>
                        <span className="font-medium">Question:</span>{' '}
                        {hasStarted ? `${sessionStatus.position + 1} of ${sessionStatus.questions?.length}` : 'Not started'}
                      </li>
                      <li>
                        <span className="font-medium">Players:</span>{' '}
                        {sessionStatus?.players?.length || 0}
                      </li>
                    </ul>
                  </div>
                  
                  <div>
                    <h3 className="text-md font-medium text-gray-900 mb-2">Current Question</h3>
                    {currentQuestion && hasStarted ? (
                      <div>
                        <p className="text-sm text-gray-600 mb-2">
                          {currentQuestion.text || `Question ${sessionStatus.position + 1}`}
                        </p>
                        <div className="flex items-center">
                          <div className="w-full bg-gray-200 rounded-full h-2.5">
                            <div 
                              className="bg-blue-600 h-2.5 rounded-full" 
                              style={{ 
                                width: `${countdown !== null && currentQuestion.duration 
                                  ? (100 - (countdown / currentQuestion.duration * 100)) 
                                  : 0}%` 
                              }}
                            ></div>
                          </div>
                          <span className="ml-2 text-sm font-medium text-gray-700">
                            {formatTime(countdown)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500">No active question</p>
                    )}
                  </div>
                </div>
                
                {/* Players list */}
                <div className="mt-6">
                  <h3 className="text-md font-medium text-gray-900 mb-2">Players</h3>
                  {sessionStatus?.players?.length > 0 ? (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                      {sessionStatus.players.map((player, index) => (
                        <div key={index} className="bg-gray-50 px-3 py-2 rounded">
                          <span className="text-sm font-medium text-gray-700">{player}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">No players have joined yet</p>
                  )}
                </div>
              </div>
              
              {/* Action buttons */}
              <div className="border-t border-gray-200 px-4 py-4 sm:px-6 bg-gray-50 flex justify-between">
                <div>
                  {sessionStatus?.active && !hasStarted && (
                    <p className="text-sm text-gray-600">
                      Game is waiting to start. Press "Next Question" to begin.
                    </p>
                  )}
                  {sessionStatus?.active && hasStarted && isLastQuestion && (
                    <p className="text-sm text-gray-600">
                      This is the last question. Press "Stop Session" to end the game.
                    </p>
                  )}
                </div>
                <div className="flex space-x-2">
                  {sessionStatus?.active && (
                    <>
                      <button
                        onClick={handleAdvance}
                        disabled={isAdvancing || isStopping}
                        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                      >
                        {isAdvancing ? 'Processing...' : 'Next Question'}
                      </button>
                      <button
                        onClick={handleStopSession}
                        disabled={isAdvancing || isStopping}
                        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
                      >
                        {isStopping ? 'Stopping...' : 'Stop Session'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Results section - shown when session has ended */}
            {!sessionStatus?.active && sessionResults && sessionResults.length > 0 && (
              <div className="bg-white shadow overflow-hidden sm:rounded-lg mb-6">
                <div className="px-4 py-5 sm:px-6 bg-green-50">
                  <h2 className="text-lg font-medium text-green-900">Session Results</h2>
                  <p className="mt-1 text-sm text-green-500">
                    Game session has ended. Here are the results:
                  </p>
                </div>
                
                {/* Top 5 Players */}
                <div className="border-t border-gray-200 px-4 py-5 sm:p-6">
                  <h3 className="text-md font-medium text-gray-900 mb-4">Top 5 Players</h3>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Rank</th>
                          <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Player</th>
                          <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Score</th>
                          <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Avg. Time</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {topPlayers.map((player, index) => (
                          <tr key={index} className={index === 0 ? "bg-yellow-50" : ""}>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{index + 1}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{player.name}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {calculatePlayerScore(player)} / {player.answers?.length || 0}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {calculateAverageTime(player)} s
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                
                {/* Question Correctness Bar Chart */}
                {questionCorrectPercentages && (
                  <div className="border-t border-gray-200 px-4 py-5 sm:p-6">
                    <h3 className="text-md font-medium text-gray-900 mb-4">Question Performance</h3>
                    <div className="bg-gray-50 p-4 rounded">
                      <div className="flex flex-col space-y-2">
                        {questionCorrectPercentages.map((percentage, index) => (
                          <div key={index} className="flex items-center">
                            <span className="text-sm font-medium text-gray-700 w-20">Q{index + 1}:</span>
                            <div className="flex-1 bg-gray-200 rounded-full h-4">
                              <div
                                className="bg-blue-600 h-4 rounded-full"
                                style={{ width: `${percentage}%` }}
                              ></div>
                            </div>
                            <span className="ml-2 text-sm font-medium text-gray-700 w-16">{percentage}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                               
                {/* Average Response Time for Questions */}
                {averageResponseTimes && (
                  <div className="border-t border-gray-200 px-4 py-5 sm:p-6">
                    <h3 className="text-md font-medium text-gray-900 mb-4">Average Response Times</h3>
                    <div className="bg-gray-50 p-4 rounded">
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                        {averageResponseTimes.map((time, index) => (
                          <div key={index} className="bg-white p-3 rounded shadow">
                            <div className="text-xs text-gray-500">Question {index + 1}</div>
                            <div className="text-lg font-bold text-indigo-600">{time} s</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
        
        {/* Results Prompt Modal */}
        {showResultsPrompt && (
          <div className="fixed z-10 inset-0 overflow-y-auto">
            <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              {/* Background overlay */}
              <div className="fixed inset-0 transition-opacity" aria-hidden="true">
                <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
              </div>
              <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
              {/* Modal panel */}
              <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full relative z-20">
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
                    onClick={handleViewResults}
                    className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                    Yes, view results
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowResultsPrompt(false);
                      navigate('/dashboard');
                    }}
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                    No, return to dashboard
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SessionControl; 