const router=require('express').Router();
const {verificarToken}=require('../../middleware/authMiddleware');
const c=require('../../controllers/sesiones/sesionController');
router.get('/',verificarToken,c.listar);
router.patch('/:id/nombre',verificarToken,c.renombrar);
router.patch('/:id/revocar',verificarToken,c.revocar);
router.patch('/usuario/:id/revocar-todas',verificarToken,c.revocarTodas);
module.exports=router;
