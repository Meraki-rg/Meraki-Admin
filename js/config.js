/**
 * El proyecto de Supabase de las matrículas. La llave es la "publicable": está hecha para ir en la
 * página. Lo que cada quien puede ver o cambiar lo deciden las reglas de la base de datos.
 * NUNCA poner aquí la llave secreta (sb_secret_… o service_role).
 */
export const SUPABASE = {
  url: 'https://tedcfcvmqprtlqmxeuzq.supabase.co',
  llave: 'sb_publishable_TfXdGQjL7Zg2ETWIXrWdLg_z1IBYuS_',
};

/**
 * La propuesta: vista "Por grupos" (en la página y en Excel), filtros de más, cupos por grupo y avisos
 * de cumpleaños y de edad. Con false, el panel queda como antes (el Excel oficial siempre está).
 */
export const PROPUESTA = true;
