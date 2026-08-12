const express = require('express');
const router = express.Router();
const memoryUpload = require('../middleware/memoryUpload.middleware');
const ctrl = require('../controllers/convert.controller');

router.post('/xlsx-to-pdf', memoryUpload.single('file'), ctrl.xlsxToPdf);

module.exports = router;
