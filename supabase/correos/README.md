# Correos de la cuenta V3D1

Los manda Supabase (Authentication › Emails) para todos los juegos. El idioma sale de `lang` y el juego de `game`, en los
datos de la cuenta al registrarse: sin `lang` van en español, y sin `game` dicen ParesPeste. Las imágenes están en
`apps/web/public/correo`, así que hay que publicar el sitio antes de poner las plantillas

- **Confirm sign up:** `confirmar-registro.html`, con el asunto `{{$l:=or .Data.lang ""}}V3D1: {{if eq $l "en"}}confirm your email{{else if eq $l "fr"}}confirme l'e-mail{{else if eq $l "pt"}}confirme o e-mail{{else if eq $l "it"}}conferma l'email{{else if eq $l "de"}}E-Mail bestätigen{{else}}confirma tu correo{{end}}`
- **Reset password:** `recuperar-contrasena.html`, con el asunto `{{$l:=or .Data.lang ""}}V3D1: {{if eq $l "en"}}your new password{{else if eq $l "fr"}}nouveau mot de passe{{else if eq $l "pt"}}sua nova senha{{else if eq $l "it"}}nuova password{{else if eq $l "de"}}neues Passwort{{else}}tu nueva contraseña{{end}}`
- **SMTP Settings › Sender name:** `V3D1`

Al sumar un juego, añade su nombre arriba en `confirmar-registro.html` y su imagen al final de los dos correos
