# Pruebas de pago con Mercado Pago (modo prueba)

Mientras `MP_ACCESS_TOKEN` sea de **prueba**, ninguna compra mueve dinero real.

## Configuración hecha (29-11-2026, vía MCP de Mercado Pago)
- **Aplicación:** Yoyoshop (ID `7316945407986524`), producto Checkout Pro.
- **Webhook** (pruebas y producción): `https://yoyo-web-theta.vercel.app/api/webhook`
  - Temas: `payment` (pagos) y `topic_chargebacks_wh` (contracargos).
  - La **clave secreta** se ve en: Mercado Pago Developers → Yoyoshop → Webhooks.
    Cópiala en Vercel como `MP_WEBHOOK_SECRET` (Production) y vuelve a desplegar.
- **Comprador de prueba:** ya existía en la cuenta; se le cargaron 50.000 CLP.
  Usuario y contraseña: Mercado Pago Developers → Cuentas de prueba.

## Tarjetas de prueba — Chile (MLC)
Vencimiento **11/30** · CVV **123** (Amex: 1234)

| Tipo | Marca | Número |
|---|---|---|
| Crédito | Mastercard | 5416 7526 0258 2580 |
| Crédito | Visa | 4168 8188 4444 7115 |
| Crédito | Amex | 3757 781744 61804 |
| Débito | Mastercard | 5241 0198 2664 6950 |
| Débito | Visa | 4023 6535 2391 4373 |

Fuente: referencia oficial del plugin de Mercado Pago. Verificar en
https://www.mercadopago.cl/developers/es/docs/your-integrations/test/cards

### Nombre del titular → resultado
| Nombre | Resultado |
|---|---|
| APRO | Aprobado |
| CONT | Pendiente |
| FUND | Rechazado: fondos insuficientes |
| OTHE | Rechazado: error general |
| CALL | Rechazado: requiere autorización |
| SECU | Rechazado: código de seguridad inválido |
| EXPI | Rechazado: tarjeta vencida |

## Prueba completa sugerida
1. Abre la tienda en una ventana privada y compra una polera.
2. En Mercado Pago, inicia sesión con el **comprador de prueba** (no con tu cuenta real).
3. Paga con una tarjeta de arriba y titular `APRO`.
4. Revisa: página de gracias, correo de "Nueva venta", pedido "Pagado" en `/admin.html`.
5. Repite con `CONT` (pendiente) y `FUND` (rechazado).
6. En el panel, abre el pedido y usa **Verificar pago en Mercado Pago**.
