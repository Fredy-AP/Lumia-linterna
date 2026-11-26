# Lumia Linterna — Expo React Native (Android)

Proyecto listo para generar el archivo `.aab` (Android App Bundle) desde Visual Studio Code y subirlo a Google Play Console.

## Requisitos en tu PC
1. Node.js 18 o superior.
2. Una cuenta gratuita en [expo.dev](https://expo.dev) (para compilar el `.aab` en la nube con EAS sin necesitar Android Studio pesado, o bien Android Studio si prefieres compilar localmente).

## Pasos en Visual Studio Code

1. Abre la carpeta `expo-android` en la terminal de VS Code:
   ```bash
   cd expo-android
   npm install
   ```

2. Inicia sesión en Expo EAS y configura el proyecto (una sola vez):
   ```bash
   npm install -g eas-cli
   eas login
   eas build:configure
   ```

3. Cambia el identificador único en `app.json` (`"package": "com.lumia.linterna"`) si quieres usar tu propio dominio (por ejemplo `com.tunombre.linterna`).

4. Genera el archivo `.aab` para Google Play Console:
   ```bash
   eas build --platform android --profile production
   ```
   Al terminar, EAS te dará el enlace para descargar directamente el archivo **`.aab`** firmado y subirlo a **Google Play Console**.
