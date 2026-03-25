import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchGame, updateGame } from '../services/gameService';

const EditQuestion = () => {
  const { gameId, questionId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  
  const [game, setGame] = useState(null);
  const [question, setQuestion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  
  // Form state
  const [formData, setFormData] = useState({
    text: '',
    type: 'single',
    timeLimit: 30,
    points: 10,
    answers: [],
    mediaType: 'none',
    mediaUrl: '',
  });
  
  useEffect(() => {
    const loadGameAndQuestion = async () => {
      try {
        setLoading(true);
        const gameData = await fetchGame(token, gameId);
        
        // Check if game has questions - if not, try localStorage
        let questions = gameData.questions || [];
        if (!questions || questions.length === 0) {
          const storedQuestions = localStorage.getItem(`game_${gameId}_questions`);
          if (storedQuestions) {
            questions = JSON.parse(storedQuestions);
            console.log('Using questions from localStorage:', questions);
            // Add the questions to the game data
            gameData.questions = questions;
          }
        }
        
        // Find the question with the matching ID
        const questionData = questions.find(
          q => q.id.toString() === questionId.toString()
        );
        
        if (!questionData) {
          setError('Question not found.');
          return;
        }
        
        setGame(gameData);
        setQuestion(questionData);
        
        // Initialize form with question data
        setFormData({
          text: questionData.text || '',
          type: questionData.type || 'single',
          timeLimit: questionData.timeLimit || 30,
          points: questionData.points || 10,
          answers: questionData.answers || [],
          mediaType: questionData.mediaType || 'none',
          mediaUrl: questionData.mediaUrl || '',
        });
        
        setError(null);
      } catch (err) {
        setError('Failed to load question. Please try again.');
        console.error('Error in loadGameAndQuestion:', err);
      } finally {
        setLoading(false);
      }
    };
    
    loadGameAndQuestion();
  }, [gameId, questionId, token]);
  
  const handleInputChange = (field, value) => {
    setFormData({
      ...formData,
      [field]: value,
    });
  };
  
  const handleAnswerChange = (index, field, value) => {
    const updatedAnswers = [...formData.answers];
    updatedAnswers[index] = {
      ...updatedAnswers[index],
      [field]: value,
    };
    
    setFormData({
      ...formData,
      answers: updatedAnswers,
    });
  };
  
  const addAnswer = () => {
    if (formData.answers.length >= 6) return;
    
    setFormData({
      ...formData,
      answers: [
        ...formData.answers,
        { id: Date.now(), text: '', isCorrect: false },
      ],
    });
  };
  
  const removeAnswer = (index) => {
    if (formData.answers.length <= 2) return;
    
    const updatedAnswers = [...formData.answers];
    updatedAnswers.splice(index, 1);
    
    setFormData({
      ...formData,
      answers: updatedAnswers,
    });
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      setSaving(true);
      
      console.log('Updating question with ID:', questionId);
      console.log('Question data:', formData);
      console.log('Current game state:', game);
      
      // Update the question in the game
      const updatedQuestions = game.questions.map(q => {
        if (q.id.toString() === questionId.toString()) {
          return {
            ...q,
            ...formData,
          };
        }
        return q;
      });
      
      // Update localStorage
      localStorage.setItem(`game_${gameId}_questions`, JSON.stringify(updatedQuestions));
      console.log('Updated questions in localStorage:', updatedQuestions);
      
      const updatedGame = {
        ...game,
        questions: updatedQuestions,
      };
      
      console.log('Sending updated game with modified question:', updatedGame);
      
      // Send the update to the server
      const result = await updateGame(token, gameId, updatedGame);
      
      if (result && result.success) {
        console.log('Question updated successfully, server response:', result);
        
        // Navigate back to the game edit page
        navigate(`/game/${gameId}`);
      } else {
        // If server update fails, at least localStorage is updated
        console.log('Server update may have failed, but localStorage is updated');
        navigate(`/game/${gameId}`);
      }
    } catch (err) {
      setError('Failed to save question. Please try again.');
      console.error('Error updating question:', err);
      setSaving(false);
    }
  };
  
  const navigateToGame = () => {
    navigate(`/game/${gameId}`);
  };
  
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <p className="text-gray-500">Loading question...</p>
      </div>
    );
  }
  
  if (error && !question) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="bg-white p-6 rounded shadow-md">
          <h2 className="text-lg font-medium text-red-600 mb-4">Error</h2>
          <p className="text-gray-700 mb-4">{error}</p>
          <button
            onClick={navigateToGame}
            className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
          >
            Back to Game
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
                  onClick={navigateToGame}
                  className="text-gray-600 hover:text-gray-900"
                >
                  Back to Game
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
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-gray-900">Edit Question</h1>
            <p className="text-sm text-gray-500">
              Game: {game.name}
            </p>
          </div>
          
          <div className="bg-white shadow rounded-lg p-6">
            <form onSubmit={handleSubmit}>
              <div className="space-y-6">
                <div>
                  <label htmlFor="question-text" className="block text-sm font-medium text-gray-700">
                    Question Text
                  </label>
                  <input
                    type="text"
                    id="question-text"
                    value={formData.text}
                    onChange={(e) => handleInputChange('text', e.target.value)}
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
                    value={formData.type}
                    onChange={(e) => handleInputChange('type', e.target.value)}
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
                      value={formData.timeLimit}
                      onChange={(e) => handleInputChange('timeLimit', parseInt(e.target.value, 10))}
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
                      value={formData.points}
                      onChange={(e) => handleInputChange('points', parseInt(e.target.value, 10))}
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
                    value={formData.mediaType}
                    onChange={(e) => handleInputChange('mediaType', e.target.value)}
                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  >
                    <option value="none">None</option>
                    <option value="youtube">YouTube Video</option>
                    <option value="image">Image</option>
                  </select>
                </div>
                
                {formData.mediaType !== 'none' && (
                  <div>
                    <label htmlFor="media-url" className="block text-sm font-medium text-gray-700">
                      {formData.mediaType === 'youtube' ? 'YouTube URL' : 'Image URL'}
                    </label>
                    <input
                      type="text"
                      id="media-url"
                      value={formData.mediaUrl}
                      onChange={(e) => handleInputChange('mediaUrl', e.target.value)}
                      className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                      placeholder={formData.mediaType === 'youtube' ? 'https://www.youtube.com/watch?v=...' : 'https://example.com/image.jpg'}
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
                      disabled={formData.answers.length >= 6}
                      className="text-sm text-indigo-600 hover:text-indigo-900 disabled:opacity-50"
                    >
                      + Add Answer
                    </button>
                  </div>
                  <div className="mt-2 space-y-3">
                    {formData.answers.map((answer, index) => (
                      <div key={answer.id} className="flex items-center space-x-3">
                        <input
                          type={formData.type === 'multiple' ? 'checkbox' : 'radio'}
                          checked={answer.isCorrect}
                          onChange={(e) => handleAnswerChange(index, 'isCorrect', e.target.checked)}
                          name="correct-answer"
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
                          disabled={formData.answers.length <= 2}
                          className="text-red-600 hover:text-red-900 disabled:opacity-50"
                        >
                          &times;
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="mt-1 text-sm text-gray-500">
                    Mark the correct answer(s). {formData.type === 'multiple' ? 'Multiple answers can be correct.' : formData.type === 'single' ? 'Only one answer can be correct.' : 'For judgment questions, mark if the statement is correct or incorrect.'}
                  </p>
                </div>
                
                <div className="flex space-x-3">
                  <button
                    type="button"
                    onClick={navigateToGame}
                    className="inline-flex justify-center py-2 px-4 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !formData.text.trim() || formData.answers.length < 2}
                    className="inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Question'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};

export default EditQuestion; 
