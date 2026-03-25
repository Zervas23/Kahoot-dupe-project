import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchGame, updateGame } from '../services/gameService';

const EditGame = () => {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  
  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [showAddQuestionModal, setShowAddQuestionModal] = useState(false);
  const [showEditMetadataModal, setShowEditMetadataModal] = useState(false);
  
  // Game metadata form
  const [gameName, setGameName] = useState('');
  const [gameThumbnail, setGameThumbnail] = useState('');
  
  // New question form
  const [newQuestion, setNewQuestion] = useState({
    text: '',
    type: 'single',
    timeLimit: 30,
    points: 10,
    answers: [
      { id: 1, text: '', isCorrect: true },
      { id: 2, text: '', isCorrect: false },
    ],
    mediaType: 'none',
    mediaUrl: '',
  });
  
  // Load any stored questions from localStorage for this game
  useEffect(() => {
    if (gameId) {
      const storedQuestions = localStorage.getItem(`game_${gameId}_questions`);
      if (storedQuestions) {
        console.log('Found stored questions in localStorage:', JSON.parse(storedQuestions));
      }
    }
  }, [gameId]);
  
  useEffect(() => {
    const loadGame = async () => {
      try {
        setLoading(true);
        const gameData = await fetchGame(token, gameId);
        
        // Check if we have questions in localStorage if none from server
        if (!gameData.questions || gameData.questions.length === 0) {
          const storedQuestions = localStorage.getItem(`game_${gameId}_questions`);
          if (storedQuestions) {
            const parsedQuestions = JSON.parse(storedQuestions);
            console.log('Using stored questions from localStorage:', parsedQuestions);
            gameData.questions = parsedQuestions;
          }
        }
        
        setGame(gameData);
        setGameName(gameData.name);
        setGameThumbnail(gameData.thumbnail || '');
        setError(null);
        console.log("Game loaded successfully:", gameData);
      } catch (err) {
        setError('Failed to load game. Please try again.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    
    loadGame();
  }, [gameId, token]);
  
  // Function to manually refresh game data
  const refreshGameData = async () => {
    try {
      setLoading(true);
      const gameData = await fetchGame(token, gameId);
      
      // Check if we have questions in localStorage if none from server
      if (!gameData.questions || gameData.questions.length === 0) {
        const storedQuestions = localStorage.getItem(`game_${gameId}_questions`);
        if (storedQuestions) {
          const parsedQuestions = JSON.parse(storedQuestions);
          console.log('Using stored questions from localStorage on refresh:', parsedQuestions);
          gameData.questions = parsedQuestions;
        }
      }
      
      console.log("Refreshed game data:", gameData);
      setGame(gameData);
      setError(null);
      return gameData;
    } catch (err) {
      setError('Failed to refresh game data. Please try again.');
      console.error("Error refreshing game:", err);
      return null;
    } finally {
      setLoading(false);
    }
  };
  
  const handleUpdateMetadata = async (e) => {
    e.preventDefault();
    
    try {
      setIsEditing(true);
      
      const updatedGame = {
        ...game,
        name: gameName,
        thumbnail: gameThumbnail,
      };
      
      await updateGame(token, gameId, updatedGame);
      
      setGame(updatedGame);
      setShowEditMetadataModal(false);
      setError(null);
    } catch (err) {
      setError('Failed to update game. Please try again.');
      console.error(err);
    } finally {
      setIsEditing(false);
    }
  };
  
  const handleAddQuestion = async (e) => {
    e.preventDefault();
    
    try {
      setIsEditing(true);
      
      // Create unique IDs for answers
      const answersWithUniqueIds = newQuestion.answers.map((answer, index) => ({
        id: Date.now() + index,
        text: answer.text,
        isCorrect: answer.isCorrect,
        // Keep only essential fields
      }));
      
      // Create a question with minimal structure to avoid inconsistencies
      const questionToAdd = {
        id: Date.now(),
        text: newQuestion.text,
        type: newQuestion.type,
        timeLimit: newQuestion.timeLimit,
        points: newQuestion.points,
        answers: answersWithUniqueIds,
        mediaType: newQuestion.mediaType,
        mediaUrl: newQuestion.mediaUrl,
      };
      
      console.log('Adding question:', questionToAdd);
      console.log('Current game state:', game);
      
      // Create a copy of the current questions array or initialize if it doesn't exist
      const updatedQuestions = [...(game.questions || [])];
      updatedQuestions.push(questionToAdd);
      
      // Always store questions in localStorage as a backup
      localStorage.setItem(`game_${gameId}_questions`, JSON.stringify(updatedQuestions));
      console.log('Saved questions to localStorage:', updatedQuestions);
      
      // Create a minimal game update with just the required fields
      const updatedGame = {
        id: game.id,
        name: game.name,
        owner: game.owner,
        questions: updatedQuestions,
        thumbnail: game.thumbnail,
      };
      
      console.log('Sending updated game with new question:', updatedGame);
      
      // Send the update to the server
      const result = await updateGame(token, gameId, updatedGame);
      
      if (result && result.success) {
        console.log('Question added successfully, server response:', result);
        
        // Explicitly refresh the game data from the server to ensure we have the latest state
        const refreshedGame = await refreshGameData();
        console.log('Game data after refresh:', refreshedGame);
        
        if (!refreshedGame) {
          console.warn('Refresh failed, using local state');
          // If the refresh failed, use the local state as fallback
          setGame({
            ...game,
            questions: updatedQuestions
          });
        }
        
        setShowAddQuestionModal(false);

        // Reset the new question form
        setNewQuestion({
          text: '',
          type: 'single',
          timeLimit: 30,
          points: 10,
          answers: [
            { id: 1, text: '', isCorrect: true },
            { id: 2, text: '', isCorrect: false },
          ],
          mediaType: 'none',
          mediaUrl: '',
        });
        
        setError(null);
      } else {
        throw new Error('Failed to add question: No success confirmation from server');
      }
    } catch (err) {
      setError('Failed to add question. Please try again.');
      console.error('Error adding question:', err);
    } finally {
      setIsEditing(false);
    }
  };
  
  const handleDeleteQuestion = async (questionId) => {
    try {
      setIsEditing(true);
      
      console.log('Deleting question with ID:', questionId);
      console.log('Current game state:', game);
      
      // Make sure we have the current questions array
      const currentQuestions = [...(game.questions || [])];
      console.log('Current questions before deletion:', currentQuestions);
      
      // Check if questions exist and the ID is valid
      if (!currentQuestions.length) {
        setError('No questions to delete');
        setIsEditing(false);
        return;
      }
      
      // Find the question to confirm it exists
      const questionToDelete = currentQuestions.find(q => q.id === questionId);
      if (!questionToDelete) {
        console.error(`Question with ID ${questionId} not found in questions array`, currentQuestions);
        setError(`Failed to delete question: ID ${questionId} not found`);
        setIsEditing(false);
        return;
      }
      
      // Filter out the question to delete - make sure the ID comparison is correct
      // Convert IDs to strings to ensure consistent comparison
      const updatedQuestions = currentQuestions.filter(q => q.id.toString() !== questionId.toString());
      console.log('Updated questions after filtering:', updatedQuestions);
      
      // Verify something was actually removed
      if (updatedQuestions.length === currentQuestions.length) {
        console.error(`Question filtering didn't remove anything. Before: ${currentQuestions.length}, After: ${updatedQuestions.length}`);
        setError('Failed to delete question: No question was removed');
        setIsEditing(false);
        return;
      }
      
      // Update localStorage - be very careful with this operation
      localStorage.setItem(`game_${gameId}_questions`, JSON.stringify(updatedQuestions));
      console.log('Updated localStorage after deletion. Questions count:', updatedQuestions.length);
      
      const updatedGame = {
        ...game,
        questions: updatedQuestions,
      };
      
      console.log('Sending updated game after question deletion:', updatedGame);
      
      // Send the update to the server
      const result = await updateGame(token, gameId, updatedGame);
      
      if (result && result.success) {
        console.log('Question deleted successfully, server response:', result);
        
        // Update the local state with the verified game state from the server
        if (result.game) {
          // Check if server game has questions before using it
          if (result.game.questions && result.game.questions.length > 0) {
            setGame(result.game);
          } else {
            // If server lost the questions, use our local state
            setGame(updatedGame);
          }
        } else {
          // If the server didn't return the updated game, use our local copy
          setGame(updatedGame);
        }
        
        setError(null);
      } else {
        // Even if server update fails, update our local state
        setGame(updatedGame);
        console.warn('Server may not have saved the deletion, but local state is updated');
      }
    } catch (err) {
      setError('Failed to delete question. Please try again.');
      console.error('Error deleting question:', err);
    } finally {
      setIsEditing(false);
    }
  };
  
  const handleNewQuestionChange = (field, value) => {
    setNewQuestion({
      ...newQuestion,
      [field]: value,
    });
  };
  
  const handleAnswerChange = (index, field, value) => {
    const updatedAnswers = [...newQuestion.answers];
    updatedAnswers[index] = {
      ...updatedAnswers[index],
      [field]: value,
    };
    
    setNewQuestion({
      ...newQuestion,
      answers: updatedAnswers,
    });
  };
  
  const addAnswer = () => {
    if (newQuestion.answers.length >= 6) return;
    
    setNewQuestion({
      ...newQuestion,
      answers: [
        ...newQuestion.answers,
        { id: Date.now(), text: '', isCorrect: false },
      ],
    });
  };
  
  const removeAnswer = (index) => {
    if (newQuestion.answers.length <= 2) return;
    
    const updatedAnswers = [...newQuestion.answers];
    updatedAnswers.splice(index, 1);
    
    setNewQuestion({
      ...newQuestion,
      answers: updatedAnswers,
    });
  };
  
  const navigateToEditQuestion = (questionId) => {
    navigate(`/game/${gameId}/question/${questionId}`);
  };
  
  const navigateToDashboard = () => {
    navigate('/dashboard');
  };
  
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <p className="text-gray-500">Loading game...</p>
      </div>
    );
  }
  
  if (error && !game) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="bg-white p-6 rounded shadow-md">
          <h2 className="text-lg font-medium text-red-600 mb-4">Error</h2>
          <p className="text-gray-700 mb-4">{error}</p>
          <button
            onClick={navigateToDashboard}
            className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-gray-100">
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              <div className="flex-shrink-0 flex items-center">
                <h1 className="text-xl font-bold text-indigo-600">BigBrain</h1>
              </div>
              <div className="ml-6 flex items-center">
                <button
                  onClick={navigateToDashboard}
                  className="text-gray-600 hover:text-gray-900"
                >
                  Back to Dashboard
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>
      
      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
            {error}
          </div>
        )}
        
        <div className="px-4 py-6 sm:px-0">
          <div className="flex justify-between mb-6">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900">{game.name}</h1>
              <p className="text-sm text-gray-500">
                {game.questions?.length || 0} Questions
              </p>
            </div>
            <div className="flex space-x-3">
              <button
                onClick={() => setShowEditMetadataModal(true)}
                className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                Edit Metadata
              </button>
              <button
                onClick={() => setShowAddQuestionModal(true)}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                Add Question
              </button>
            </div>
          </div>
          
          {game.thumbnail && (
            <div className="mb-6">
              <img 
                src={game.thumbnail} 
                alt={game.name} 
                className="h-48 w-auto object-cover rounded-md" 
              />
            </div>
          )}
          
          {(!game.questions || game.questions.length === 0) ? (
            <div className="bg-white shadow rounded-lg p-6 text-center">
              <p className="text-gray-500">This game has no questions yet. Add a question to get started.</p>
            </div>
          ) : (
            <div className="bg-white shadow overflow-hidden sm:rounded-md">
              <ul className="divide-y divide-gray-200">
                {game.questions.map((question, index) => (
                  <li key={question.id} className="px-6 py-4 flex items-center justify-between">
                    <div className="cursor-pointer" onClick={() => navigateToEditQuestion(question.id)}>
                      <div className="flex items-center">
                        <span className="flex-shrink-0 h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-medium">
                          {index + 1}
                        </span>
                        <div className="ml-4">
                          <h3 className="text-lg font-medium text-gray-900">{question.text}</h3>
                          <div className="flex space-x-3 text-sm text-gray-500">
                            <p>{question.type === 'single' ? 'Single Choice' : question.type === 'multiple' ? 'Multiple Choice' : 'Judgment'}</p>
                            <p>{question.timeLimit} seconds</p>
                            <p>{question.points} points</p>
                            <p>{question.answers?.length || 0} answers</p>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <button
                        onClick={() => navigateToEditQuestion(question.id)}
                        className="text-indigo-600 hover:text-indigo-900"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteQuestion(question.id)}
                        className="text-red-600 hover:text-red-900"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>
      
      {/* Add Question Modal */}
      {showAddQuestionModal && (
        <div className="fixed z-10 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            {/* Background overlay */}
            <div className="fixed inset-0 transition-opacity" aria-hidden="true">
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            {/* Modal panel */}
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full relative z-20">
              <form onSubmit={handleAddQuestion}>
                <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="sm:flex sm:items-start">
                    <div className="mt-3 text-center sm:mt-0 sm:text-left w-full">
                      <h3 className="text-lg leading-6 font-medium text-gray-900">Add New Question</h3>
                      <div className="mt-4 space-y-4">
                        <div>
                          <label htmlFor="question-text" className="block text-sm font-medium text-gray-700">
                            Question Text
                          </label>
                          <input
                            type="text"
                            id="question-text"
                            value={newQuestion.text}
                            onChange={(e) => handleNewQuestionChange('text', e.target.value)}
                            required
                            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                          />
                        </div>
                        
                        <div>
                          <label htmlFor="question-type" className="block text-sm font-medium text-gray-700">
                            Question Type
                          </label>
                          <select
                            id="question-type"
                            value={newQuestion.type}
                            onChange={(e) => handleNewQuestionChange('type', e.target.value)}
                            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                          >
                            <option value="single">Single Choice</option>
                            <option value="multiple">Multiple Choice</option>
                            <option value="judgment">Judgment</option>
                          </select>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="time-limit" className="block text-sm font-medium text-gray-700">
                              Time Limit (seconds)
                            </label>
                            <input
                              type="number"
                              id="time-limit"
                              min="1"
                              value={newQuestion.timeLimit}
                              onChange={(e) => handleNewQuestionChange('timeLimit', parseInt(e.target.value, 10))}
                              required
                              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                            />
                          </div>
                          <div>
                            <label htmlFor="points" className="block text-sm font-medium text-gray-700">
                              Points
                            </label>
                            <input
                              type="number"
                              id="points"
                              min="1"
                              value={newQuestion.points}
                              onChange={(e) => handleNewQuestionChange('points', parseInt(e.target.value, 10))}
                              required
                              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                            />
                          </div>
                        </div>
                        
                        <div>
                          <label htmlFor="media-type" className="block text-sm font-medium text-gray-700">
                            Media Type
                          </label>
                          <select
                            id="media-type"
                            value={newQuestion.mediaType}
                            onChange={(e) => handleNewQuestionChange('mediaType', e.target.value)}
                            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                          >
                            <option value="none">None</option>
                            <option value="youtube">YouTube Video</option>
                            <option value="image">Image</option>
                          </select>
                        </div>
                          
                        {newQuestion.mediaType !== 'none' && (
                          <div>
                            <label htmlFor="media-url" className="block text-sm font-medium text-gray-700">
                              {newQuestion.mediaType === 'youtube' ? 'YouTube URL' : 'Image URL'}
                            </label>
                            <input
                              type="text"
                              id="media-url"
                              value={newQuestion.mediaUrl}
                              onChange={(e) => handleNewQuestionChange('mediaUrl', e.target.value)}
                              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                              placeholder={newQuestion.mediaType === 'youtube' ? 'https://www.youtube.com/watch?v=...' : 'https://example.com/image.jpg'}
                            />
                          </div>
                        )}
                          
                        <div>
                          <div className="flex justify-between items-center">
                            <label className="block text-sm font-medium text-gray-700">
                                Answers
                            </label>
                            <button
                              type="button"
                              onClick={addAnswer}
                              disabled={newQuestion.answers.length >= 6}
                              className="text-sm text-indigo-600 hover:text-indigo-900 disabled:opacity-50"
                            >
                                + Add Answer
                            </button>
                          </div>
                          <div className="mt-2 space-y-3">
                            {newQuestion.answers.map((answer, index) => (
                              <div key={answer.id} className="flex items-center space-x-3">
                                <input
                                  type={newQuestion.type === 'multiple' ? 'checkbox' : 'radio'}
                                  checked={answer.isCorrect}
                                  onChange={(e) => handleAnswerChange(index, 'isCorrect', e.target.checked)}
                                  className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300"
                                />
                                <input
                                  type="text"
                                  value={answer.text}
                                  onChange={(e) => handleAnswerChange(index, 'text', e.target.value)}
                                  placeholder={`Answer ${index + 1}`}
                                  required
                                  className="block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeAnswer(index)}
                                  disabled={newQuestion.answers.length <= 2}
                                  className="text-red-600 hover:text-red-900 disabled:opacity-50"
                                >
                                    &times;
                                </button>
                              </div>
                            ))}
                          </div>
                          <p className="mt-1 text-sm text-gray-500">
                              Mark the correct answer(s). {newQuestion.type === 'multiple' ? 'Multiple answers can be correct.' : newQuestion.type === 'single' ? 'Only one answer can be correct.' : 'For judgment questions, mark if the statement is correct or incorrect.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                  <button
                    type="submit"
                    disabled={isEditing || !newQuestion.text.trim()}
                    className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
                  >
                    {isEditing ? 'Adding...' : 'Add Question'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddQuestionModal(false)}
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                      Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
        
      {/* Edit Metadata Modal */}
      {showEditMetadataModal && (
        <div className="fixed z-10 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            {/* Background overlay */}
            <div className="fixed inset-0 transition-opacity" aria-hidden="true">
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            {/* Modal panel */}
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full relative z-20">
              <form onSubmit={handleUpdateMetadata}>
                <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="sm:flex sm:items-start">
                    <div className="mt-3 text-center sm:mt-0 sm:text-left w-full">
                      <h3 className="text-lg leading-6 font-medium text-gray-900">Edit Game Details</h3>
                      <div className="mt-4 space-y-4">
                        <div>
                          <label htmlFor="game-name" className="block text-sm font-medium text-gray-700">
                              Game Name
                          </label>
                          <input
                            type="text"
                            id="game-name"
                            value={gameName}
                            onChange={(e) => setGameName(e.target.value)}
                            required
                            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                          />
                        </div>
                          
                        <div>
                          <label htmlFor="game-thumbnail" className="block text-sm font-medium text-gray-700">
                              Thumbnail URL (optional)
                          </label>
                          <input
                            type="text"
                            id="game-thumbnail"
                            value={gameThumbnail}
                            onChange={(e) => setGameThumbnail(e.target.value)}
                            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                            placeholder="https://example.com/image.jpg"
                          />
                          <p className="mt-1 text-sm text-gray-500">
                              Enter a URL for the game thumbnail image.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                  <button
                    type="submit"
                    disabled={isEditing || !gameName.trim()}
                    className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
                  >
                    {isEditing ? 'Saving...' : 'Save Changes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEditMetadataModal(false)}
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                      Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
  
export default EditGame; 
