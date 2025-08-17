# Offline Armour - Diagram Annotation Webapp

A powerful web application for annotating diagrams and tracking defects with offline capabilities.

## Features

- 📊 **Diagram Annotation**: Interactive diagram annotation with leader lines and defect tracking
- 🗂️ **Asset Folders**: Automatic organization of diagrams by payload/asset context
- 🏷️ **Defect Management**: Advanced defect filtering, status tracking, and photo management
- 💾 **Offline Support**: Local database with caching for offline functionality
- 📸 **Image Caching**: Smart image caching system for better performance
- 📤 **Export/Import**: Full data export/import capabilities

## Project Structure

```
Offline Armour/
├── client/          # React frontend (Vite + TypeScript)
├── server/          # Express.js backend
├── package.json     # Root package.json for deployment
├── .replit         # Replit configuration
└── replit.nix      # Replit environment setup
```

## Local Development

1. **Install dependencies:**
   ```bash
   npm run install-all
   ```

2. **Run development servers:**
   ```bash
   npm run dev
   ```

3. **Access the application:**
   - Frontend: http://localhost:5173
   - Backend: http://localhost:5170

## Replit Deployment

### Quick Deploy to Replit:

1. **Upload to Replit:**
   - Go to [replit.com](https://replit.com)
   - Click "Create Repl"
   - Choose "Import from GitHub" or "Upload files"
   - Upload your project folder

2. **Configure Environment:**
   - Replit will automatically detect the Node.js project
   - The `.replit` file configures the run command
   - The `replit.nix` file sets up the environment

3. **Install Dependencies:**
   ```bash
   npm run install-all
   ```

4. **Start the Application:**
   ```bash
   npm start
   ```

5. **Access Your App:**
   - Replit will provide a URL like: `https://your-repl-name.username.repl.co`
   - The app will be accessible on this URL

### Important Notes for Replit:

- **Ports**: The app is configured to work with Replit's port system
- **Host**: Vite is configured to bind to `0.0.0.0` for external access
- **Environment**: Uses Node.js 20 for compatibility
- **Concurrent**: Runs both frontend and backend simultaneously

### Troubleshooting:

1. **If the app doesn't start:**
   ```bash
   npm run install-all
   npm start
   ```

2. **If ports conflict:**
   - Replit automatically handles port assignment
   - The app will use the assigned ports

3. **For development mode:**
   ```bash
   npm run dev
   ```

## Technologies Used

- **Frontend**: React 18, TypeScript, Vite, Material-UI, Konva
- **Backend**: Express.js, Node.js
- **Database**: Dexie (IndexedDB)
- **Caching**: Custom image caching system
- **State Management**: Zustand

## Usage

1. **Load Asset Data**: Run queries with payload to load defects
2. **Upload Diagrams**: Upload diagram images for annotation
3. **Annotate**: Drag defects onto diagrams to create annotations
4. **Export**: Download asset-specific data or export all data

---

**Ready for Replit deployment!** 🚀
