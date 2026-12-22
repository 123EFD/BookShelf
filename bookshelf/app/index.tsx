import { StyleSheet, Text, View, Pressable, Button, TextInput } from "react-native";
import { useState, useEffect } from "react";
import DateTimePicker , {DateTimePickerEvent } from "@react-native-community/datetimepicker";
import * as Cryoto from 'expo-crypto';
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import { initializePlannerDatabase, SUBJECTS } from "../src/data/planner-db";
import type { Assignment } from "../src/domain/planner";

export default function Page() {
  return (
    <SQLiteProvider databaseName="bookshelf.db" onInit={initializePlannerDatabase}>
      <PlannerScreen />
    </SQLiteProvider>
  );
}

function PlannerScreen() {
  const db = useSQLiteContext();
  const [assignmentTitle, setAssignmentTitle] = useState("");
  const [savedAssignments, setSavedAssignments] = useState<Assignment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [titleId, setTitleId] = useState("");
  const [date, setDate] = useState<Date | null>(null);
  const [mode, setMode] = useState<"date" | "time">("date");
  const [show, setShow] = useState(false);
  const [editId, setEditId] = useState<string | null>(null); //null means adding new assignment
  const [toggleDone, setToggleDone] = useState(false); // State to trigger re-render when toggling done status
  const [isSaving, setIsSaving] = useState(false); 

  useEffect(() => {
    setDate(new Date());
  }, []);
  //useEffect to update the date when the user selects a new date or time

  const onChange = (event: DateTimePickerEvent, selectedDate: Date | undefined) => {
     // Update the date only if the user pressed "OK" / selected a date
    if (event.type === "set" && selectedDate) {
      setDate(selectedDate);
    }
  };

  const dueDate = date ? date.getTime() : NaN;

  const showMode = (currentMode: "date" | "time") => {
    setShow(true);
    setMode(currentMode);
  };
  
  const selectedSubject = SUBJECTS.find((subject) => subject.id === titleId);

  async function handleSave() {
    if (isSaving) return; // Prevent multiple saves

    const trimTitle = assignmentTitle.trim();

    if (!selectedSubject) {
      setError("Please select a subject.");
      return;
    }

    if (!trimTitle) {
      setError("Please enter an assignment title.");
      return;
    }

    if (!Number.isFinite(dueDate)) {
      setError("Please select a valid date and time.");
      return;
    }

    const existingAssignment = savedAssignments.find(item => item.id === editId);

    const newAssignment: Assignment = {
      id: existingAssignment?.id ?? Cryoto.randomUUID(),
      subjectId: titleId,
      title: trimTitle,
      dueAtMs: dueDate,
      done: existingAssignment?.done ?? false,
    };

    setIsSaving(true);
    try {
      if (existingAssignment) {
        await db.runAsync(
          'UPDATE assignments SET subject_id = ?, title = ?, due_at_ms = ? WHERE id = ?',
          [newAssignment.subjectId, newAssignment.title, newAssignment.dueAtMs, newAssignment.id]
        );
        setEditId(null);        
      } else {
        await db.runAsync(
          'INSERT INTO assignments (id, subject_id, title, due_at_ms, done) VALUES (?, ?, ?, ?, ?)',
          [newAssignment.id, newAssignment.subjectId, newAssignment.title, newAssignment.dueAtMs, newAssignment.done]
        )
      }

      setSavedAssignments(previous => existingAssignment
        ? previous.map(item => item.id === editId ? newAssignment : item)
        : [...previous, newAssignment]);      

    } catch (err) {
      console.error("Error saving assignment:", err);
    }
    setIsSaving(false);
  }

  function handleEdit(item: Assignment) {
    setEditId(item.id);
    setAssignmentTitle(item.title);
    setTitleId(item.subjectId);
    setDate(new Date(item.dueAtMs));
  }

  function checkBoxToggle(item: Assignment) {
    setSavedAssignments(previous => previous.map(a => a.id === item.id ? { ...a, done: !a.done } : a));
    setToggleDone(!toggleDone);
  }

  return (
    <View style={styles.container}>
      <View style={styles.main}>
        <Text style={styles.title}>BookShelf</Text>
        <Text style={styles.subtitle}>Selected: {date?.toLocaleString() || "No date selected"}</Text>

        {show && date && (
          <DateTimePicker
            value={date}
            mode={mode}
            is24Hour={true}
            onValueChange={(_event, selectedDate) => setDate(selectedDate)}
          />
        )}

        <View style={styles.buttonGroup}>
          <Pressable
            onPress={() => showMode("date")}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Select Date</Text>
          </Pressable>
          <Pressable
            onPress={() => showMode("time")}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Select Time</Text>
          </Pressable>
        </View>

        {SUBJECTS.map((subject) => {
          const isSelected = subject.id === titleId;
          return (
            <Pressable
              key={subject.id}
              onPress={() => setTitleId(subject.id)}
              style={[styles.button, isSelected && styles.selectedButton]}
            >
              <Text style={[styles.buttonText, isSelected && styles.selectedButtonText]}>
                {subject.title}
              </Text>
            </Pressable>
          );
        })}

        <Text>Assignment Title:</Text>
        <TextInput
          style={{ height: 40, borderColor: 'gray', borderWidth: 1, marginBottom: 12, paddingHorizontal: 8, fontSize: 25 }}
          value={assignmentTitle}
          onChangeText={setAssignmentTitle}
          placeholder={selectedSubject ? `Enter a title for ${selectedSubject.title}` : "Select a subject first"}
        />
        {selectedSubject && (
          <Text style={styles.subtitle}>Stored: {selectedSubject.title}</Text>
        )}

        <Button title="Save" onPress={handleSave} disabled={isSaving} />
        {error ? <Text>{error}</Text>: null}

        {savedAssignments.map(item => (
          <View key={item.id}>
            <Text>{item.title}</Text>
            <Button title="Edit" onPress={() => handleEdit(item)} />
            <Button title={item.done ? "Mark as Not Done" : "Mark as Done"} onPress={() => checkBoxToggle(item)} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    padding: 24,
  },
  main: {
    flex: 1,
    justifyContent: "center",
    maxWidth: 960,
    marginHorizontal: "auto",
  },
  title: {
    fontSize: 64,
    fontWeight: "bold",
  },
  subtitle: {
    fontSize: 36,
    color: "#38434D",
  },
  button: {
    backgroundColor: "#841584",
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginVertical: 8,
    borderRadius: 6,
  },
  selectedButton: {
    backgroundColor: "#5A0F5A",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 18,
    textAlign: "center",
  },
  selectedButtonText: {
    color: "#FFFFFF",
  },
  buttonGroup: {
    flexDirection: "row",
    gap: 12,
  }
});
