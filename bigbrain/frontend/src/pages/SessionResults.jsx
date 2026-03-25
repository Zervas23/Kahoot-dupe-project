import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSessionResults, getSessionStatus } from '../services/gameService';
import { 
  Chart as ChartJS, 
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
} from 'chart.js';
import { Bar, Line, Pie } from 'react-chartjs-2';

// Register the Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
);

const SessionResults = () => {
  const { sessionId } = useParams();
  const { token } = useAuth();
  const [results, setResults] = useState([]);
  const [sessionInfo, setSessionInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chartsLoaded, setChartsLoaded] = useState(true); // Set to true since we're using ES imports
  const [isDemoMode, setIsDemoMode] = useState(false);

  // When component mounts, check for demo mode
  useEffect(() => {
    // Check if we're in demo mode
    const useDemoResults = localStorage.getItem('use_demo_results') === 'true';
    const sessionIsDemoSession = sessionId && sessionId.startsWith('demo-');
    setIsDemoMode(useDemoResults || sessionIsDemoSession);
    
    // Try to collect player names from localStorage
    try {
      const existingPlayerInfo = localStorage.getItem('playerInfo');
      if (existingPlayerInfo) {
        const playerData = JSON.parse(existingPlayerInfo);
        console.log('Found player info in localStorage:', playerData);
      }
    } catch (err) {
      console.error('Error reading player info from localStorage:', err);
    }
  }, [sessionId]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        
        // Make API calls one at a time to avoid potential race conditions
        console.log('Fetching session status for session ID:', sessionId);
        let statusData;
        try {
          statusData = await getSessionStatus(token, sessionId);
          console.log('Session status data:', statusData);
          setSessionInfo(statusData);
        } catch (statusErr) {
          console.error('Error fetching session status:', statusErr);
          // Continue to results even if status fails
        }
        
        console.log('Fetching session results for session ID:', sessionId);
        const resultsData = await getSessionResults(token, sessionId);
        console.log('Session results data:', resultsData);
        
        // Ensure results is always an array
        let processedResults = [];
        if (Array.isArray(resultsData)) {
          processedResults = resultsData;
        } else if (resultsData && typeof resultsData === 'object') {
          // If it's an object, convert to an array
          processedResults = Object.values(resultsData);
        }
        
        setResults(processedResults);
        
        setError(null);
      } catch (err) {
        console.error('Error loading session data:', err);
        setError(`Failed to load results: ${err.message}`);
      } finally {
        setLoading(false);
      }
    };

    if ((token && sessionId) || isDemoMode) {
      fetchData();
    } else {
      setError('Missing session ID or authentication token');
    }
  }, [token, sessionId, isDemoMode]);

  // Function to turn off demo mode
  const handleDisableDemoMode = () => {
    localStorage.removeItem('use_demo_results');
    setIsDemoMode(false);
    // Navigate back to dashboard
    window.location.href = '/dashboard';
  };
  
  // Safe array spread operator that handles null/undefined values
  const safeSpread = (arr) => {
    if (!arr || !Array.isArray(arr)) return [];
    return [...arr];
  };

  // Calculate total score for each player
  const calculatePlayerScore = (playerAnswers) => {
    if (!playerAnswers || !playerAnswers.answers) return 0;
    
    return safeSpread(playerAnswers.answers).reduce((total, answer) => {
      return total + (answer.correct ? 1 : 0);
    }, 0);
  };

  // Calculate average response time for each player
  const calculateAverageTime = (playerAnswers) => {
    if (!playerAnswers || !playerAnswers.answers || !playerAnswers.answers.length) return 0;
    
    let totalTime = 0;
    let count = 0;
    
    safeSpread(playerAnswers.answers).forEach(answer => {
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

  // Sort players by score (highest first)
  const sortedResults = safeSpread(results).sort((a, b) => {
    const scoreA = calculatePlayerScore(a);
    const scoreB = calculatePlayerScore(b);
    
    if (scoreB !== scoreA) {
      return scoreB - scoreA; // Sort by score first
    }
    
    // If scores are equal, sort by average time (faster first)
    const timeA = calculateAverageTime(a);
    const timeB = calculateAverageTime(b);
    return timeA - timeB;
  });

  // Get the top 5 players for the leaderboard
  const topPlayers = sortedResults.slice(0, 5);

  // Chart options and data preparation functions...
  // (These will only be executed if chartsLoaded is true)

  return (
    <div className="min-h-screen bg-gray-100 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Session Results</h1>
            {isDemoMode && (
              <div className="mt-2 inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-purple-100 text-purple-800">
                Demo Mode
              </div>
            )}
          </div>
          <div className="flex space-x-3">
            {isDemoMode && (
              <button
                onClick={handleDisableDemoMode}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-red-700 bg-red-100 hover:bg-red-200"
              >
                Exit Demo Mode
              </button>
            )}
            <Link
              to="/dashboard"
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-indigo-700 bg-indigo-100 hover:bg-indigo-200"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
        
        {error && (
          <div className="mb-6 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
            {error}
          </div>
        )}
        
        {isDemoMode && (
          <div className="mb-6 bg-purple-100 border border-purple-400 text-purple-700 px-4 py-3 rounded relative">
            This is a demo of the session results visualization using simulated player data.
          </div>
        )}
        
        {loading ? (
          <div className="flex justify-center py-8">
            <p className="text-gray-500">Loading results...</p>
          </div>
        ) : !results || results.length === 0 ? (
          <div className="bg-white shadow rounded-lg p-6 text-center">
            <p className="text-gray-500">No results available for this session. The game may not have ended yet or no players have joined.</p>
          </div>
        ) : (
          <>
            {/* Top Players Leaderboard */}
            <div className="bg-white shadow overflow-hidden sm:rounded-lg mb-6">
              <div className="px-4 py-5 sm:px-6">
                <h2 className="text-lg font-medium text-gray-900">Top Players</h2>
                <p className="mt-1 text-sm text-gray-500">
                  The best performers in this session
                </p>
              </div>
              <div className="border-t border-gray-200">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Rank
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Player
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Score
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Avg. Time (s)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {topPlayers.length > 0 ? (
                      topPlayers.map((player, index) => (
                        <tr key={index} className={index === 0 ? "bg-yellow-50" : ""}>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {index + 1}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              <div className="ml-4">
                                <div className="text-sm font-medium text-gray-900">
                                  {player.name || 'Anonymous'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {calculatePlayerScore(player)} / {player.answers?.length || 0}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {calculateAverageTime(player)} s
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="4" className="px-6 py-4 text-center text-sm text-gray-500">
                          No player data available
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            
            {/* Detailed Results */}
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Detailed Results</h2>
            
            {sortedResults.length > 0 ? (
              sortedResults.map((player, playerIndex) => (
                <div key={playerIndex} className="bg-white shadow overflow-hidden sm:rounded-lg mb-6">
                  <div className="px-4 py-5 sm:px-6 bg-gray-50">
                    <h3 className="text-lg font-medium text-gray-900">{player.name || 'Anonymous'}</h3>
                    <p className="mt-1 text-sm text-gray-500">
                      Score: {calculatePlayerScore(player)} / {player.answers?.length || 0}
                    </p>
                  </div>
                  <div className="border-t border-gray-200">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Question #
                          </th>
                          <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Answer(s)
                          </th>
                          <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Correct
                          </th>
                          <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Time (s)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {safeSpread(player.answers).map((answer, index) => {
                          // Calculate time difference
                          let responseTime = '-';
                          try {
                            if (answer.answeredAt && answer.questionStartedAt) {
                              responseTime = ((new Date(answer.answeredAt) - new Date(answer.questionStartedAt)) / 1000).toFixed(2);
                            }
                          } catch (err) {
                            console.error('Error calculating response time:', err);
                          }
                            
                          return (
                            <tr key={index}>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {index + 1}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {safeSpread(answer.answers).join(', ') || '-'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {answer.correct ? (
                                  <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                                    Correct
                                  </span>
                                ) : (
                                  <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                                    Incorrect
                                  </span>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {responseTime} s
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            ) : (
              <div className="bg-white shadow rounded-lg p-6 text-center">
                <p className="text-gray-500">No player data available</p>
              </div>
            )}
            
            {/* Only render charts if there are top players */}
            {topPlayers.length > 0 && renderCharts()}
          </>
        )}
      </div>
    </div>
  );
  // Function to render charts - separated to avoid errors if Chart.js isn't loaded
  function renderCharts() {
    // Prepare data for question correctness chart
    const prepareQuestionCorrectnessData = () => {
      if (!results.length || !results[0]?.answers?.length) return null;

      const questionCount = results[0].answers.length;
      const labels = Array.from({ length: questionCount }, (_, i) => `Q${i + 1}`);
      const correctCounts = Array(questionCount).fill(0);
      const totalCounts = Array(questionCount).fill(0);

      // Count correct answers for each question
      results.forEach(player => {
        if (player.answers) {
          player.answers.forEach((answer, index) => {
            totalCounts[index]++;
            if (answer.correct) {
              correctCounts[index]++;
            }
          });
        }
      });

      // Calculate percentages
      const percentages = correctCounts.map((correct, i) => 
        totalCounts[i] ? Math.round((correct / totalCounts[i]) * 100) : 0
      );

      return {
        labels,
        datasets: [
          {
            label: 'Percentage of Correct Answers',
            data: percentages,
            backgroundColor: 'rgba(75, 192, 192, 0.6)',
            borderColor: 'rgba(75, 192, 192, 1)',
            borderWidth: 1,
          },
        ],
      };
    };

    // Prepare data for average response time chart
    const prepareResponseTimeData = () => {
      if (!results.length || !results[0]?.answers?.length) return null;

      const questionCount = results[0].answers.length;
      const labels = Array.from({ length: questionCount }, (_, i) => `Q${i + 1}`);
      const timeSums = Array(questionCount).fill(0);
      const counts = Array(questionCount).fill(0);

      // Sum response times for each question
      results.forEach(player => {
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
      const averageTimes = timeSums.map((sum, i) => 
        counts[i] ? parseFloat((sum / counts[i]).toFixed(2)) : 0
      );

      return {
        labels,
        datasets: [
          {
            label: 'Average Response Time (seconds)',
            data: averageTimes,
            backgroundColor: 'rgba(153, 102, 255, 0.6)',
            borderColor: 'rgba(153, 102, 255, 1)',
            tension: 0.1,
            fill: false,
          },
        ],
      };
    };

    // Chart options
    const barOptions = {
      responsive: true,
      plugins: {
        legend: {
          position: 'top',
        },
        title: {
          display: true,
          text: 'Question Performance',
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          max: 100,
          title: {
            display: true,
            text: 'Percentage Correct (%)'
          }
        }
      }
    };

    const lineOptions = {
      responsive: true,
      plugins: {
        legend: {
          position: 'top',
        },
        title: {
          display: true,
          text: 'Average Response Time per Question',
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: 'Time (seconds)'
          }
        }
      }
    };

    // Data for charts
    const correctnessData = prepareQuestionCorrectnessData();
    const responseTimeData = prepareResponseTimeData();

    return (
      <div className="mt-8">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Analytics</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* Question Correctness Chart */}
          <div className="bg-white p-4 rounded-lg shadow">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Question Performance</h3>
            {correctnessData ? (
              <Bar data={correctnessData} options={barOptions} />
            ) : (
              <p className="text-gray-500 text-center py-8">No data available for visualization</p>
            )}
          </div>
          
          {/* Average Response Time Chart */}
          <div className="bg-white p-4 rounded-lg shadow">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Response Time Analysis</h3>
            {responseTimeData ? (
              <Line data={responseTimeData} options={lineOptions} />
            ) : (
              <p className="text-gray-500 text-center py-8">No data available for visualization</p>
            )}
          </div>
        </div>
      </div>
    );
  }
};

export default SessionResults; 