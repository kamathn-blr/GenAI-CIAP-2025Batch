// Local development entry point
const app = require('./src/app');
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API Doc & Test Assistant on http://localhost:${port}  (docs: /api/docs)`));
