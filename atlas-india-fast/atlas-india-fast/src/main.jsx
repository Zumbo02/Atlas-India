
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

class Boundary extends React.Component {
  state = { failed:false };
  static getDerivedStateFromError() { return { failed:true }; }
  render() { return this.state.failed ? <p role="alert">Something went wrong. <button onClick={()=>location.reload()}>Reload</button></p> : this.props.children; }
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Boundary><App /></Boundary>
  </React.StrictMode>
);
