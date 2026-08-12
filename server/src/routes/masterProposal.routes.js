const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/masterProposal.controller');

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.patch('/:id', ctrl.update);
router.post('/:id/default', ctrl.setDefault);
router.post('/:id/archive', ctrl.archive);
router.post('/:id/restore', ctrl.restore);

module.exports = router;
