/**
 * Returns a dataURL for a file
 * @param {File} file - The file to convert
 * @returns {Promise<string>} - Promise resolving to the data URL
 */
export const fileToDataUrl = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}; 