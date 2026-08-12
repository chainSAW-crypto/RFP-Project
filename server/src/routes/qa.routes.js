const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/qa.controller');

router.get('/', ctrl.list);
router.get('/pending', ctrl.listPending);
router.post('/', ctrl.create);
router.patch('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);
router.post('/:id/approve', ctrl.approve);
router.post('/:id/reject', ctrl.reject);

module.exports = router;
