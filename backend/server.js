'use strict';
const { createBackend } = require('./app');

createBackend().then(({ app }) => {
  const port = Number(process.env.PORT || 8080);
  app.listen(port, () => console.log(JSON.stringify({ event: 'backend_started', port, database: 'hostel_management' })));
}).catch(error => { console.error(error); process.exitCode = 1; });
