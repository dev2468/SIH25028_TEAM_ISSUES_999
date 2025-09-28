import React, { useEffect, useState } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import './App.css'; 

const UNASSIGNED_SESSIONS = {
  "B.Tech (AI)-VII-A": [
    "Lab for Reinforcement Learning (Faculty: Prof. Prateeksha Shanoj)"
  ]
};

const App = () => {
  const [TIMETABLE_DATA, setTIMETABLE_DATA] = useState({});
  const [timetable, setTimetable] = useState({});
  const [selectedDiv, setSelectedDiv] = useState("");

  const START_HOUR = 8;
  const END_HOUR = 18;
  const HOURS = END_HOUR - START_HOUR;
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const DAY_KEYS = DAYS;
  const PERIOD_LABELS = Array.from({ length: HOURS }, (_, i) => {
    const s = START_HOUR + i;
    const fmt = (h) => (h < 10 ? `0${h}:00` : `${h}:00`);
    return `${fmt(s)} - ${fmt(s + 1)}`;
  });

  const isSameSession = (a, b) => {
    if (!a || !b) return false;
    return a.subject === b.subject && a.faculty === b.faculty && a.room === b.room && a.type === b.type;
  };

  useEffect(() => {
    fetch("http://127.0.0.1:8000/division_timetables")
      .then((res) => res.json())
      .then((data) => {
        setTIMETABLE_DATA(data);
        const clone = {};
        Object.keys(data).forEach((div) => {
          clone[div] = {};
          DAY_KEYS.forEach((day) => {
            const arr = data[div]?.[day] ?? Array.from({ length: HOURS }, () => null);
            clone[div][day] = Array.from({ length: HOURS }, (_, i) => (arr[i] ?? null));
          });
        });
        setTimetable(clone);
        setSelectedDiv(Object.keys(data)[0] || "");
      })
      .catch((err) => console.error("Failed to fetch timetable data:", err));
  }, []);

  function computeSpan(div, day, idx) {
    const arr = timetable[div][day];
    if (!arr[idx]) return 0;
    let span = 1;
    for (let k = idx + 1; k < HOURS; k++) {
      if (isSameSession(arr[idx], arr[k])) span++;
      else break;
    }
    return span;
  }

  const canPlaceSpanAt = (div, day, idx, span) => {
    if (idx + span > HOURS) return false;
    const arr = timetable[div][day];
    for (let k = idx; k < idx + span; k++) if (arr[k] !== null) return false;
    return true;
  };

  const onDragEnd = (result) => {
    if (!result.destination) return;
    const [srcDay, srcIdxStr] = result.source.droppableId.split("__");
    const [dstDay, dstIdxStr] = result.destination.droppableId.split("__");
    const srcIdx = Number(srcIdxStr);
    const dstIdx = Number(dstIdxStr);
    const div = selectedDiv;

    const srcArr = timetable[div][srcDay];
    const srcCell = srcArr[srcIdx];
    if (!srcCell) return;
    if (srcIdx > 0 && isSameSession(srcArr[srcIdx - 1], srcCell)) return;

    const span = computeSpan(div, srcDay, srcIdx);
    const newTable = JSON.parse(JSON.stringify(timetable));
    for (let k = 0; k < span; k++) newTable[div][srcDay][srcIdx + k] = null;
    if (!canPlaceSpanAt(div, dstDay, dstIdx, span)) return;
    for (let k = 0; k < span; k++) newTable[div][dstDay][dstIdx + k] = { ...srcCell };
    setTimetable(newTable);
  };

  const exportToPdf = async (divToExport = selectedDiv) => {
    const el = document.getElementById("timetable-root");
    if (!el) return alert("Timetable element not found (id='timetable-root').");
    try {
      const scale = 2;
      const canvas = await html2canvas(el, { scale, useCORS: true, logging: false });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const pxToPt = 72 / 96;
      const imgWidthPt = canvas.width * pxToPt;
      const imgHeightPt = canvas.height * pxToPt;
      const scaleFactor = Math.min(1, pageWidth / imgWidthPt);
      const finalImgWidth = imgWidthPt * scaleFactor;
      const finalImgHeight = imgHeightPt * scaleFactor;
      pdf.addImage(imgData, "PNG", (pageWidth - finalImgWidth) / 2, 20, finalImgWidth, finalImgHeight);
      pdf.save(`${divToExport.replace(/[/\\?%*:|"<> ]+/g, "_")}_timetable.pdf`);
    } catch (err) {
      console.error("Export failed:", err);
      alert("PDF export failed — check console for details.");
    }
  };

  const emptyCell = (key) => <td key={key} className="cell"></td>;

  const getSubjectFacultyMap = (data) => {
    const map = {};
    Object.values(data).forEach((days) => {
      Object.values(days).forEach((periods) => {
        periods.forEach((cell) => {
          if (cell) {
            if (!map[cell.subject]) map[cell.subject] = new Set();
            map[cell.subject].add(cell.faculty);
          }
        });
      });
    });
    Object.keys(map).forEach((key) => {
      map[key] = Array.from(map[key]);
    });
    return map;
  };

  const renderTable = (div) => {
    if (!div || !timetable[div]) return null;
    const table = timetable[div];
    const skip = {};
    DAY_KEYS.forEach((day) => {
      skip[day] = Array.from({ length: HOURS }, () => false);
      for (let i = 0; i < HOURS; i++) {
        const cell = table[day][i];
        if (cell && (i === 0 || !isSameSession(cell, table[day][i - 1]))) {
          const span = computeSpan(div, day, i);
          for (let k = 1; k < span; k++) if (i + k < HOURS) skip[day][i + k] = true;
        }
      }
    });

    const subjMap = getSubjectFacultyMap(TIMETABLE_DATA[selectedDiv] ? { [selectedDiv]: TIMETABLE_DATA[selectedDiv] } : {});

    return (
      <div className="table-container">
        {/* TIMETABLE */}
        <div id="timetable-root" className="timetable-wrap">
          <table className="timetable">
            <thead>
              <tr>
                <th className="time-header">Time / Day</th>
                {DAY_KEYS.map(d => <th key={d}>{d}</th>)}
              </tr>
            </thead>
            <DragDropContext onDragEnd={onDragEnd}>
              <tbody>
                {PERIOD_LABELS.map((label, pIdx) => (
                  <tr key={label}>
                    <td className="time-cell">{label}</td>
                    {DAY_KEYS.map(day => {
                      if (skip[day][pIdx]) return null;
                      const cell = table[day][pIdx];
                      if (!cell) {
                        const droppableId = `${day}__${pIdx}`;
                        return (
                          <Droppable key={`${day}_${pIdx}`} droppableId={droppableId}>
                            {(provided, snapshot) => (
                              <td ref={provided.innerRef} {...provided.droppableProps} className={snapshot.isDraggingOver ? "cell cell-over" : "cell"}>
                                {provided.placeholder}
                              </td>
                            )}
                          </Droppable>
                        );
                      }
                      const arr = table[day];
                      const isHead = (pIdx === 0) || !isSameSession(cell, arr[pIdx - 1]);
                      if (!isHead) return emptyCell(`${day}_${pIdx}_fallback`);
                      const span = computeSpan(div, day, pIdx);
                      const droppableId = `${day}__${pIdx}`;
                      return (
                        <td key={`${day}_${pIdx}`} rowSpan={span} className="cell">
                          <Droppable droppableId={droppableId}>
                            {(provided, snapshot) => (
                              <div ref={provided.innerRef} {...provided.droppableProps}>
                                <Draggable draggableId={`${div}__${day}__${pIdx}`} index={0}>
                                  {(prov, snap) => (
                                    <div ref={prov.innerRef} {...prov.draggableProps} {...prov.dragHandleProps} className={`card ${cell.type.toLowerCase()}`}>
                                      <div className="subject">{cell.subject}</div>
                                      <div className="meta">{cell.faculty}</div>
                                      <div className="room">{cell.room}</div>
                                      <div className="meta">{span > 1 ? `${span} hrs` : "1 hr"} — {cell.type}</div>
                                    </div>
                                  )}
                                </Draggable>
                                {provided.placeholder}
                              </div>
                            )}
                          </Droppable>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </DragDropContext>
          </table>
        </div>

        {/* RIGHT PANEL */}
        <div className="right-panel">
          <div className="panel unassigned">
            <h4>Unassigned Sessions</h4>
            <ul>
              {(UNASSIGNED_SESSIONS[selectedDiv] || []).map((s, i) => <li key={i}>{s}</li>)}
              {(!UNASSIGNED_SESSIONS[selectedDiv] || UNASSIGNED_SESSIONS[selectedDiv].length === 0) && <li>All sessions assigned!</li>}
            </ul>
          </div>

          <div className="panel subject-faculty">
            <h4>Subjects & Faculty</h4>
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Faculty</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(subjMap).map(([subject, faculties]) => (
                  <tr key={subject}>
                    <td>{subject}</td>
                    <td>{faculties.join(", ")}</td>
                  </tr>
                ))}
                {Object.keys(subjMap).length === 0 && (
                  <tr>
                    <td colSpan={2} className="no-subjects">No subjects found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const divisions = Object.keys(timetable);

  return (
    <div className="page">
      <h2>Timetable  (08:00–18:00)</h2>
      <div className="division-select">
        <label>Division:</label>
        <select value={selectedDiv} onChange={(e) => setSelectedDiv(e.target.value)}>
          {divisions.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        <button onClick={() => exportToPdf(selectedDiv)}>Download PDF</button>
      </div>
      {renderTable(selectedDiv)}
    </div>
  );
};

export default App;
