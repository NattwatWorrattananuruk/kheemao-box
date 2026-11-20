# KheeMao Box dashboard

React + Vite. It runs on the built-in simulator until the gateway writes to Firebase.

```
npm install
npm run dev        # http://localhost:5173
```

- **Mock mode** (default): `src/data/simulator.js` fakes node-01 plus SIM nodes node-02 and node-03, the gateway, blow sessions and the AI verdict. Use the Simulator bar to check in a key, run a test blow of any class, or speed the clock up 60x.
- **Live mode**: copy `.env.example` to `.env.local`, set `VITE_DATA_SOURCE=firebase` and the Firebase web config. Never commit `.env.local`.
- The message and Firestore shapes the gateway must produce are in `src/data/contract.md`. The release limit and elimination rate are in `src/data/model.js`.
