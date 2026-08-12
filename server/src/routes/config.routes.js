const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/config.controller');

router.get('/handoff', ctrl.getHandoffConfig);

module.exports = router;
