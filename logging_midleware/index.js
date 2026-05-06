const axios = require('axios');

const LOG_API_URL = 'http://20.207.122.201/evaluation-service/logs';

async function log(stack, level, pkg, message) {
  try {
    const response = await axios.post(LOG_API_URL, {
      stack,
      level,
      package: pkg,
      message
    });
    return response.data;
  } catch (error) {
    console.error('Logging failed:', error.message);
  }
}

module.exports = { log };
