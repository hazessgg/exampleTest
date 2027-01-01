export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#eef4fb', 100: '#dbe7f5', 500: '#194b85', 600: '#194b85', 700: '#102b50' },
        navy: { 50: '#eef4fb', 100: '#dbe7f5', 800: '#102b50', 950: '#071a33' },
        gold: { 100: '#f8efda', 500: '#d6ad58', 600: '#c89a3f' }
      },
      fontFamily: { sans: ['Be Vietnam Pro', 'Inter', 'system-ui', 'Segoe UI', 'sans-serif'], heading: ['Be Vietnam Pro', 'Inter', 'sans-serif'] },
      boxShadow: { card: '0 10px 30px rgba(16,43,80,.06)', elevated: '0 18px 45px rgba(16,43,80,.12)' }
    }
  },
  plugins: []
};
