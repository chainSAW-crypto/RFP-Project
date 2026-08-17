import axios from 'axios';

// Relative by default, so the bundle works unchanged wherever it is served:
// in production Express serves both the app and /api from one origin, and in
// dev vite.config.js proxies /api through to :5000. An absolute default would
// be baked in at build time and silently point a deployed build at the
// visitor's own machine — a failure that looks like a broken server.
const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api'
});

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default axiosClient;
