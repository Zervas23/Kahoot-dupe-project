import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getPlayerResults } from '../services/playerService';

const PlayerResults = () => {
  const { playerId } = useParams();
  const navigate = useNavigate();
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [playerInfo, setPlayerInfo] = useState(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Load player info from localStorage
  useEffect(() => {
    const storedPlayerInfo = localStorage.getItem('playerInfo');
    if (storedPlayerInfo) {
      setPlayerInfo(JSON.parse(storedPlayerInfo));
    }
    
    // Check if we're in demo mode
    const useDemoResults = localStorage.getItem('use_demo_results') === 'true';
    setIsDemoMode(useDemoResults);
  }, []);

  // Load player results
  useEffect(() => {
    const fetchResults = async () => {
      if (!playerId) return;
      
      try {
        setLoading(true);
        const data = await getPlayerResults(playerId);
        console.log('Player results:', data);
        
        // Ensure the results are properly formatted
        let processedResults = [];
        if (Array.isArray(data)) {
          processedResults = data;
        } else if (data && data.answers && Array.isArray(data.answers)) {
          processedResults = data.answers;
        } else if (data && typeof data === 'object') {
          // Try to extract answers from the response
          const possibleAnswers = 
            data.answers || 
            data.answerList || 
            data.results || 
            data.questionResults;
            
          if (Array.isArray(possibleAnswers)) {
            processedResults = possibleAnswers;
          } else {
            // Last resort: convert object to array if it has numeric keys
            const objValues = Object.entries(data)
              .filter(([key]) => !isNaN(key) || !isNaN(key.replace('q', '')))
              .map(([_, value]) => value);
              
            if (objValues.length > 0) {
              processedResults = objValues;
            }
          }
        }
        
        setResults(processedResults);
        setError(null);
      } catch (err) {
        console.error('Error loading player results:', err);
        setError(err.message || 'Failed to load results');
      } finally {
        setLoading(false);
      }
    };
    
    fetchResults();
  }, [playerId]);

  // Calculate total score
  const calculateScore = () => {
    if (!results) return 0;
    
    return results.reduce((total, answer) => total + (answer.correct ? 1 : 0), 0);
  };

  // Calculate average time
  const calculateAverageTime = () => {
    if (!results || results.length === 0) return 0;
    
    let totalTime = 0;
    let count = 0;
    
    results.forEach(answer => {
      if (answer.answeredAt && answer.questionStartedAt) {
        const time = new Date(answer.answeredAt) - new Date(answer.questionStartedAt);
        if (time > 0) {
          totalTime += time;
          count++;
        }
      }
    });
    
    return count > 0 ? (totalTime / count / 1000).toFixed(2) : 0; // Convert to seconds
  };

  // Prepare data for response time chart
  const prepareResponseTimeData = () => {
    if (!results || results.length === 0) return null;

    const responseTimeData = results.map((answer, index) => {
      if (answer.answeredAt && answer.questionStartedAt) {
        return {
          question: `Q${index + 1}`,
          time: ((new Date(answer.answeredAt) - new Date(answer.questionStartedAt)) / 1000).toFixed(2)
        };
      }
      return { question: `Q${index + 1}`, time: 0 };
    });

    return responseTimeData;
  };

  // Function to return back to join screen and reset demo mode
  const handleBackToHome = () => {
    if (isDemoMode) {
      // Clear demo mode
      localStorage.removeItem('use_demo_results');
    }
    
    navigate('/');
  };

  const responseTimes = prepareResponseTimeData();
  
  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center p-4">
      <div className="bg-white p-6 rounded-lg shadow-lg max-w-3xl w-full my-8">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-indigo-600">Game Results</h1>
          <p className="text-gray-600 mt-2">
            {playerInfo ? `Player: ${playerInfo.playerName}` : 'Your results'}
          </p>
          {isDemoMode && (
            <div className="mt-2 inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-indigo-100 text-indigo-800">
              Demo Mode
            </div>
          )}
        </div>
        
        {error && (
          <div className="mb-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
            {error}
          </div>
        )}

        {loading ? (
          <div className="text-center py-8">
            <p className="text-gray-500">Loading your results...</p>
          </div>
        ) : !results ? (
          <div className="text-center py-8">
            <p className="text-gray-500">No results available.</p>
            <button
              onClick={handleBackToHome}
              className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
            >
              Back to Home
            </button>
          </div>
        ) : (
          <>
            {/* Summary */}
            <div className="bg-indigo-50 p-6 rounded-lg mb-6">
              <h2 className="text-xl font-semibold text-indigo-900 mb-4">Your Performance</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-lg shadow">
                  <p className="text-gray-500 text-sm">Final Score</p>
                  <p className="text-3xl font-bold text-indigo-600">{calculateScore()} / {results.length}</p>
                </div>
                
                <div className="bg-white p-4 rounded-lg shadow">
                  <p className="text-gray-500 text-sm">Average Response Time</p>
                  <p className="text-3xl font-bold text-indigo-600">{calculateAverageTime()}s</p>
                </div>
              </div>
            </div>
            
            {/* Response Time Visualization */}
            {responseTimes && responseTimes.length > 0 && (
              <div className="bg-white p-6 rounded-lg shadow-lg mb-6">
                <h2 className="text-xl font-semibold text-gray-800 mb-4">Response Times</h2>
                <div className="overflow-x-auto">
                  <div className="min-w-full">
                    {responseTimes.map((item, index) => (
                      <div key={index} className="mb-3">
                        <div className="flex items-center mb-1">
                          <span className="w-14 text-sm font-medium text-gray-700">{item.question}:</span>
                          <span className="w-14 text-sm font-medium text-indigo-600 ml-2">{item.time}s</span>
                        </div>
                        <div className="flex-1 bg-gray-200 rounded-full h-4 overflow-hidden">
                          <div 
                            className="bg-indigo-500 h-4 rounded-full" 
                            style={{ 
                              width: `${Math.min(100, (parseFloat(item.time) / 30) * 100)}%`
                            }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            
            {/* Detailed Results */}
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Question Breakdown</h2>
            
            <div className="overflow-hidden border border-gray-200 sm:rounded-lg mb-6">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Question
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Your Answer
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Result
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Time
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {results.map((result, index) => {
                    // Calculate response time
                    let responseTime = '-';
                    if (result.answeredAt && result.questionStartedAt) {
                      responseTime = ((new Date(result.answeredAt) - new Date(result.questionStartedAt)) / 1000).toFixed(2) + 's';
                    }
                    
                    return (
                      <tr key={index}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {result.questionText || `Question ${index + 1}`}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {result.answers && result.answers.length > 0 
                            ? result.answers.join(', ') 
                            : 'No answer'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {result.correct ? (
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
                          {responseTime}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            
            <div className="text-center">
              <button
                onClick={handleBackToHome}
                className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
              >
                Back to Home
              </button>
              
              {isDemoMode && (
                <div className="mt-4 text-xs text-gray-500">
                  Demo mode will be turned off when you return to the home screen
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default PlayerResults; 
        
