const p = (name, lat, lng, type, state) => ({ name, lat, lng, type, state });
export const SITES = [
  p("Bhadla Solar Park",27.54,71.91,"Solar","Rajasthan"), p("Pavagada Solar Park",14.25,77.45,"Solar","Karnataka"),
  p("Rewa Ultra Mega Solar",24.48,81.58,"Solar","Madhya Pradesh"), p("Kurnool Ultra Mega Solar Park",15.68,78.28,"Solar","Andhra Pradesh"),
  p("Muppandal Wind Farm",8.26,77.55,"Wind","Tamil Nadu"), p("Jaisalmer Wind Park",26.92,70.9,"Wind","Rajasthan"),
  p("Khavda Renewable Energy Park",23.9,69.7,"Solar and wind","Gujarat"),
];
export const CITIES = [["Bhopal",23.26,77.41],["Bhubaneswar",20.3,85.82],["Indore",22.72,75.86],["Delhi",28.61,77.21],["Mumbai",19.08,72.88],["Bengaluru",12.97,77.59],["Chennai",13.08,80.27],["Kolkata",22.57,88.36],["Hyderabad",17.39,78.49],["Pune",18.52,73.86],["Ahmedabad",23.02,72.57],["Jaipur",26.91,75.79],["Lucknow",26.85,80.95],["Surat",21.17,72.83],["Nagpur",21.15,79.09],["Patna",25.59,85.14],["Chandigarh",30.73,76.78],["Kochi",9.93,76.27],["Guwahati",26.14,91.74],["Srinagar",34.08,74.8],["Leh",34.15,77.58],["Itanagar",27.08,93.61],["Visakhapatnam",17.69,83.22]].map(c=>p(c[0],c[1],c[2],"City",""));
export const localMatches = q => { const t=q.trim().toLowerCase(); return t.length<2 ? [] : [...CITIES,...SITES].filter(s=>s.name.toLowerCase().split(" ").some(w=>w.startsWith(t)) || s.name.toLowerCase().startsWith(t)).slice(0,5).map(s=>({ id:`local-${s.name}`, name:s.name, display_name:[s.name,s.state,"India"].filter(Boolean).join(", "), lat:s.lat, lon:s.lng })); };
