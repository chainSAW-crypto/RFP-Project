const express = require('express');
const router = express.Router();
const upload = require('../middleware/upload.middleware');
const ctrl = require('../controllers/upload.controller');

router.post('/', upload.single('rfpFile'), ctrl.uploadRfp);

module.exports = router;
