const express = require('express');
const axios = require('axios');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for all origins in development/production
app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '25mb' }));
app.use(cookieParser());

// Serve static files from the React app build directory
app.use(express.static(path.join(__dirname, '../client/dist')));

// Cookie value for upstream auth
const ADV_COOKIE = process.env.ADV_COOKIE;
const BASE_URL = 'https://builder.onplan.app:5000';

function getAxios() {
  console.log('[server] Creating axios with cookie:', ADV_COOKIE ? 'SET' : 'MISSING');
  return axios.create({
    baseURL: BASE_URL,
    withCredentials: true,
    headers: {
      Cookie: `advantage=${ADV_COOKIE}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      Referer: BASE_URL,
      'X-Requested-With': 'XMLHttpRequest'
    },
    maxRedirects: 0, // Don't follow redirects to login page
    validateStatus: function (status) {
      return status >= 200 && status < 400; // Reject redirects
    }
  });
}

app.get('/api/defects', async (req, res) => {
  try {
    const client = getAxios();
    const { data } = await client.get('/api/data/defectcrack/getDashboardData');
    res.json(data);
  } catch (err) {
    console.error('Error fetching defects', err?.response?.status, err?.message);
    res.status(err?.response?.status || 500).json({ message: 'Failed to fetch defects' });
  }
});

app.post('/api/defects/query', async (req, res) => {
  try {
    const client = getAxios();
    console.log('[server] POST getDashboardCount body size', JSON.stringify(req.body || {}).length);
    const { data } = await client.post('/api/data/defectcrack/getDashboardCount', req.body);
    res.json(data);
  } catch (err) {
    const status = err?.response?.status || 500;
    const msg = err?.response?.data || { message: 'Failed to query defects' };
    console.error('Error querying defects', status, err?.message);
    res.status(status).json(msg);
  }
});

app.post('/api/defects/search', async (req, res) => {
  try {
    const client = getAxios();
    console.log('[server] POST getDashboardData body size', JSON.stringify(req.body || {}).length);
    const { data } = await client.post('/api/data/defectcrack/getDashboardData', req.body);
    res.json(data);
  } catch (err) {
    const status = err?.response?.status || 500;
    const msg = err?.response?.data || { message: 'Failed to search defects' };
    console.error('Error searching defects', status, err?.message);
    res.status(status).json(msg);
  }
});

app.get('/api/defects/:id/photos', async (req, res) => {
  try {
    const client = getAxios();
    const { id } = req.params;
    console.log('[server] photos -> upstream', `/api/defectphoto/getDefectPhotos/${id}`);
    const upstream = await client.get(`/api/defectphoto/getDefectPhotos/${id}`);
    console.log('[server] photos <- status', upstream.status, 'type', typeof upstream.data, 'isArray', Array.isArray(upstream.data), 'len', Array.isArray(upstream.data) ? upstream.data.length : 'n/a');
    res.json(upstream.data);
  } catch (err) {
    console.error('Error fetching photos', err?.response?.status, err?.message);
    res.status(err?.response?.status || 500).json({ message: 'Failed to fetch photos' });
  }
});

app.get('/api/defects/:id/history', async (req, res) => {
  try {
    const client = getAxios();
    const { id } = req.params;
    console.log('[server] history -> upstream', `/api/data/defectcrack/getFullHistory/${id}`);
    const upstream = await client.get(`/api/data/defectcrack/getFullHistory/${id}`);
    const imagesLen = upstream?.data?.data?.images ? upstream.data.data.images.length : 0;
    console.log('[server] history <- status', upstream.status, 'images', imagesLen);
    res.json(upstream.data);
  } catch (err) {
    console.error('Error fetching history', err?.response?.status, err?.message);
    res.status(err?.response?.status || 500).json({ message: 'Failed to fetch history' });
  }
});

app.get('/api/proxy/image', async (req, res) => {
  try {
    const path = req.query.path;
    if (typeof path !== 'string' || !/^\/(upload|image)\//.test(path)) {
      console.warn('[server] image proxy invalid path', path);
      return res.status(400).json({ message: 'Invalid image path' });
    }
    const client = getAxios();
    console.log('[server] image -> upstream', path);
    const response = await client.get(path, { responseType: 'stream' });
    const contentType = response.headers['content-type'] || 'application/octet-stream';
    console.log('[server] image <- status', response.status, 'content-type', contentType);
    res.setHeader('Content-Type', contentType);
    response.data.pipe(res);
  } catch (err) {
    console.error('Error proxying image', err?.response?.status, err?.message);
    res.status(err?.response?.status || 500).end();
  }
});

// Catch all handler: send back React's index.html file for client-side routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
  console.log(`Serving React app from: ${path.join(__dirname, '../client/dist')}`);
});


