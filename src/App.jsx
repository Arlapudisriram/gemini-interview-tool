import { useState, useEffect, useRef } from "react";

function App() {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [feedbackLoadingStatus, setFeedbackLoadingStatus] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [question, setQuestion] = useState(null);
  const [questionStatus, setQuestionStatus] = useState(true);

  const recognitionRef = useRef(null);

  // Serverless function call
  const callGemini = async (prompt) => {
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });

      const data = await res.json();

      if (data.error) {
        console.error("Serverless function error:", data.error);
        return "";
      }

      // Gemini response text is inside data.candidates[0].content[0].text
      return data?.candidates?.[0]?.content?.[0]?.text || "";

    } catch (err) {
      console.error("Error calling serverless function:", err);
      return "";
    }
  };

  // Initialize Speech Recognition
  useEffect(() => {
    const fetchQuestion = async () => await getQuestion();
    fetchQuestion();

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (e) => {
      let interimTranscript = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        interimTranscript += e.results[i][0].transcript;
      }
      setTranscript(interimTranscript);
    };

    recognitionRef.current = recognition;
  }, []);

  const handleStartListening = () => {
    setIsListening(true);
    setTranscript("");
    recognitionRef.current.start();
  };

  const handleStopListening = async () => {
    setIsListening(false);
    recognitionRef.current.stop();
    await getFeedback();
  };

  const handleReAttempt = () => {
    setFeedback(null);
    handleStartListening();
  };

  // Get a new question from Gemini
  const getQuestion = async () => {
    setQuestionStatus(true);
    setFeedback(null);
    setTranscript("");

    const prompt = `
You are an AI interview coach. Generate one random JavaScript interview question each time you are prompted. 
Respond ONLY with the question, starting with name (Question :) and ending with a question mark. 
Do NOT include greetings, explanations, examples, or any additional text. 
Ensure the question is not repeated across responses.
`;

    try {
      const questionText = await callGemini(prompt);
      setQuestion(questionText || "Failed to load question.");
    } catch (err) {
      console.error("Error fetching question:", err);
      setQuestion("Failed to load question.");
    } finally {
      setQuestionStatus(false);
    }
  };

  // Get feedback from Gemini
  const getFeedback = async () => {
    setFeedbackLoadingStatus(true);

    const prompt = `
You are an interview coach. The answers you'll review are from speech-to-text transcription. Ignore minor speech errors. Respond with JSON only:

{
  "correctness": <0-5>,
  "completeness": <0-5>,
  "feedback": "<max 150 words>"
}

Question: ${question || "unknown"}
Answer: ${transcript}
`;

    try {
      const text = await callGemini(prompt);
      const cleaned = text.replace(/```json/g, "").replace(/```/g, "").trim();

      try {
        const feedbackJson = JSON.parse(cleaned);
        setFeedback(feedbackJson);
      } catch (e) {
        console.error("Failed to parse JSON:", e, cleaned);
        setFeedback(null);
      }
    } catch (err) {
      console.error("Error fetching feedback:", err);
    } finally {
      setFeedbackLoadingStatus(false);
    }
  };

  return (
    <div className="w-full h-screen overflow-hidden">
      <div className="bg-blue-600 py-4">
        <div className="flex items-center gap-2 w-full text-white font-bold text-lg max-w-6xl mx-auto justify-between md:text-xl">
          <h1>INTERVIEW GPT (Gemini)</h1>
          <h1>Home</h1>
        </div>
      </div>

      <div
        className={`max-w-4xl mx-auto sm:flex-col md:flex-col lg:flex-row ${
          feedbackLoadingStatus || feedback ? "flex" : "text-center"
        }`}
      >
        {/* Question & Answer */}
        <div
          className={`${
            feedbackLoadingStatus || feedback
              ? "w-full md:w-1/2 h-screen p-5"
              : "max-w-xl mx-auto"
          }`}
        >
          <h1 className="text-lg sm:text-xl md:text-xl font-semibold mt-24 md:mt-16">
            {questionStatus ? "Loading Question..." : question}
          </h1>

          <div className="mb-6 md:mb-6">
            <p className="mt-8 text-md md:text-md font-semibold">Record your Answer</p>
            <p className="text-sm md:text-sm text-neutral-700 mt-1 mb-4 md:mb-4">
              Try to answer the question accurately in max 2 minutes. When you stop, Gemini will evaluate your response.
            </p>
          </div>

          <div
            className={`flex flex-wrap gap-2 items-center ${
              feedbackLoadingStatus || feedback ? "" : "justify-center"
            }`}
          >
            <button
              onClick={isListening ? handleStopListening : handleStartListening}
              className={`text-white px-5 py-2 text-sm md:text-base rounded-full ${
                isListening ? "bg-black" : "bg-blue-600"
              } ${feedback ? "hidden" : ""}`}
            >
              {isListening ? "Submit Answer" : "Start Answering"}
            </button>

            <button
              onClick={handleReAttempt}
              className={`px-4 py-2 text-sm md:text-base ${
                feedback ? "bg-neutral-200 rounded-full" : ""
              }`}
            >
              {feedback ? "Re Attempt Question" : ""}
            </button>

            <button
              onClick={getQuestion}
              className={`px-4 py-2 text-sm md:text-base ${
                isListening ? "hidden" : "bg-neutral-200 border rounded-full"
              }`}
            >
              {isListening ? "" : "Next Question"}
            </button>
          </div>

          <p className="text-blue-600 mt-8 text-sm md:text-lg font-semibold">{transcript}</p>
        </div>

        {/* Feedback */}
        <div
          className={`${
            feedbackLoadingStatus || feedback
              ? "w-1/2 h-screen p-5 border-l border-border md:border-t-0 md:border-l md:p-6 lg:p-10"
              : "w-0"
          }`}
        >
          {feedback && (
            <div className="mt-24 md:mt-16">
              <h1 className="text-xl font-semibold mb-8 underline underline-offset-4">Feedback :</h1>
              <p>{feedbackLoadingStatus ? "Analyzing your answer..." : ""}</p>

              <div className="border p-3 rounded-lg my-2">
                <div className="flex items-center justify-between">
                  <h1>Correctness</h1>
                  <p>{feedback.correctness}/5</p>
                </div>
                <div className="flex gap-1 mt-2">
                  {[...Array(5)].map((_, i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 ${
                        i < Number(feedback.correctness) ? "bg-blue-600" : "bg-neutral-200"
                      }`}
                    ></div>
                  ))}
                </div>
              </div>

              <div className="border p-3 rounded-lg my-2">
                <div className="flex items-center justify-between">
                  <h1>Completeness</h1>
                  <p>{feedback.completeness}/5</p>
                </div>
                <div className="flex gap-1 mt-2">
                  {[...Array(5)].map((_, i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 ${
                        i < Number(feedback.completeness) ? "bg-blue-600" : "bg-neutral-200"
                      }`}
                    ></div>
                  ))}
                </div>
              </div>

              <p className="text-sm md:text-base mt-3">{feedback.feedback}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;

























// import { useState, useEffect, useRef } from "react";

// function App() {
//   const [isListening, setIsListening] = useState(false);
//   const [transcript, setTranscript] = useState("");
//   const [feedbackLoadingStatus, setFeedbackLoadingStatus] = useState(false);
//   const [feedback, setFeedback] = useState(null);
//   const [reAttempt, setReAttempt] = useState(false);
//   const [question, setQuestion] = useState(null);
//   const [questionStatus, setQuestionStatus] = useState(true);

//   const recognitionRef = useRef(null);

//   // Helper to call Vercel serverless function
//   const callGemini = async (prompt) => {
//   try {
//     const res = await fetch("/api/generate", {
//       method: "POST",
//       headers: { "Content-Type": "application/json" },
//       body: JSON.stringify({ prompt }),
//     });

//     const data = await res.json();

//     if (data.error) {
//       console.error("Serverless function error:", data.error);
//       return null;
//     }

//     return data;

//   } catch (err) {
//     console.error("Error calling serverless function:", err);
//     return null;
//   }
// };


//   useEffect(() => {
//     const fetchQuestion = async () => {
//       await getQuestion();
//     };
//     fetchQuestion();

//     const SpeechRecognition =
//       window.SpeechRecognition || window.webkitSpeechRecognition;

//     const recognition = new SpeechRecognition();
//     recognition.continuous = true;
//     recognition.interimResults = true;

//     recognition.onresult = (e) => {
//       let interimTranscript = "";
//       for (let i = e.resultIndex; i < e.results.length; i++) {
//         interimTranscript += e.results[i][0].transcript;
//       }
//       setTranscript(interimTranscript);
//     };

//     recognitionRef.current = recognition;
//   }, []);

//   const handleStartListening = () => {
//     setIsListening(true);
//     setTranscript("");
//     recognitionRef.current.start();
//   };

//   const handleStopListening = async () => {
//     setIsListening(false);
//     recognitionRef.current.stop();
//     await getFeedback();
//   };

//   const handleReAttempt = () => {
//     setFeedback(null);
//     handleStartListening();
//   };

//   // Get Question from Gemini via serverless function
//   const getQuestion = async () => {
//     setQuestionStatus(true);
//     setFeedback(null);
//     setTranscript("");

//     const prompt = `
// You are an AI interview coach. Generate one random JavaScript interview question each time you are prompted. 
// Respond ONLY with the question, starting with name (Question :) and ending with a question mark. 
// Do NOT include greetings, explanations, examples, or any additional text. 
// Ensure the question is not repeated across responses.
// `;

//     try {
//       const result = await callGemini(prompt);
//       let questionText = result.response.text().trim();
//       questionText = questionText.replace(/```/g, "").trim();
//       setQuestion(questionText);
//     } catch (err) {
//       console.error("Error fetching question:", err);
//       setQuestion("Failed to load question.");
//     } finally {
//       setQuestionStatus(false);
//     }
//   };

//   // Get Feedback from Gemini via serverless function
//   const getFeedback = async () => {
//     setFeedbackLoadingStatus(true);

//     const prompt = `
// You are an interview coach. The answers you'll review are from speech-to-text transcription. Ignore minor speech errors. Respond with JSON only:

// {
//   "correctness": <0-5>,
//   "completeness": <0-5>,
//   "feedback": "<max 150 words>"
// }

// Question: ${question || "unknown"}
// Answer: ${transcript}
// `;

//     try {
//       const result = await callGemini(prompt);
//       const rawText = result.response.text();
//       const cleaned = rawText.replace(/```json/g, "").replace(/```/g, "").trim();

//       try {
//         const feedbackJson = JSON.parse(cleaned);
//         setFeedback(feedbackJson);
//       } catch (e) {
//         console.error("Failed to parse JSON:", e, cleaned);
//         setFeedback(null);
//       }
//     } catch (err) {
//       console.error("Error fetching feedback:", err);
//     } finally {
//       setFeedbackLoadingStatus(false);
//     }
//   };

//   return (
//     <div className="w-full h-screen overflow-hidden">
//       <div className="bg-blue-600 py-4">
//         <div className="flex items-center gap-2 w-full text-white font-bold text-lg max-w-6xl mx-auto justify-between md:text-xl">
//           <h1>INTERVIEW GPT (Gemini)</h1>
//           <h1>Home</h1>
//         </div>
//       </div>

//       <div
//         className={`max-w-4xl mx-auto sm:flex-col md:flex-col lg:flex-row ${
//           feedbackLoadingStatus || feedback ? "flex" : "text-center"
//         }`}
//       >
//         {/* Question & Answer */}
//         <div
//           className={`${
//             feedbackLoadingStatus || feedback
//               ? "w-full md:w-1/2 h-screen p-5"
//               : "max-w-xl mx-auto"
//           }`}
//         >
//           <h1 className="text-lg sm:text-xl md:text-xl font-semibold mt-24 md:mt-16">
//             {questionStatus ? "Loading Question..." : question}
//           </h1>

//           <div className="mb-6 md:mb-6">
//             <p className="mt-8 text-md md:text-md font-semibold">Record your Answer</p>
//             <p className="text-sm md:text-sm text-neutral-700 mt-1 mb-4 md:mb-4">
//               Try to answer the question accurately in max 2 minutes. When you stop, Gemini will evaluate your response.
//             </p>
//           </div>

//           <div
//             className={`flex flex-wrap gap-2 items-center ${
//               feedbackLoadingStatus || feedback ? "" : "justify-center"
//             }`}
//           >
//             <button
//               onClick={isListening ? handleStopListening : handleStartListening}
//               className={`text-white px-5 py-2 text-sm md:text-base rounded-full ${
//                 isListening ? "bg-black" : "bg-blue-600"
//               } ${feedback ? "hidden" : ""}`}
//             >
//               {isListening ? "Submit Answer" : "Start Answering"}
//             </button>

//             <button
//               onClick={handleReAttempt}
//               className={`px-4 py-2 text-sm md:text-base ${
//                 feedback ? "bg-neutral-200 rounded-full" : ""
//               }`}
//             >
//               {feedback ? "Re Attempt Question" : ""}
//             </button>

//             <button
//               onClick={getQuestion}
//               className={`px-4 py-2 text-sm md:text-base ${
//                 isListening ? "hidden" : "bg-neutral-200 border rounded-full"
//               }`}
//             >
//               {isListening ? "" : "Next Question"}
//             </button>
//           </div>

//           <p className="text-blue-600 mt-8 text-sm md:text-lg font-semibold">{transcript}</p>
//         </div>

//         {/* Feedback */}
//         <div
//           className={`${
//             feedbackLoadingStatus || feedback
//               ? "w-1/2 h-screen p-5 border-l border-border md:border-t-0 md:border-l md:p-6 lg:p-10"
//               : "w-0"
//           }`} 
//         >
//           {feedback && (
//             <div className="mt-24 md:mt-16">
//               <h1 className="text-xl font-semibold mb-8 underline underline-offset-4">Feedback :</h1>
//               <p>{feedbackLoadingStatus ? "Analyzing your answer..." : ""}</p>

//               <div className="border p-3 rounded-lg my-2">
//                 <div className="flex items-center justify-between">
//                   <h1>Correctness</h1>
//                   <p>{feedback.correctness}/5</p>
//                 </div>
//                 <div className="flex gap-1 mt-2">
//                   {[...Array(5)].map((_, i) => (
//                     <div
//                       key={i}
//                       className={`h-1 flex-1 ${
//                         i < Number(feedback.correctness) ? "bg-blue-600" : "bg-neutral-200"
//                       }`}
//                     ></div>
//                   ))}
//                 </div>
//               </div>

//               <div className="border p-3 rounded-lg my-2">
//                 <div className="flex items-center justify-between">
//                   <h1>Completeness</h1>
//                   <p>{feedback.completeness}/5</p>
//                 </div>
//                 <div className="flex gap-1 mt-2">
//                   {[...Array(5)].map((_, i) => (
//                     <div
//                       key={i}
//                       className={`h-1 flex-1 ${
//                         i < Number(feedback.completeness) ? "bg-blue-600" : "bg-neutral-200"
//                       }`}
//                     ></div>
//                   ))}
//                 </div>
//               </div>
//               <p className="text-sm md:text-base mt-3">{feedback.feedback}</p>
//             </div>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// }

// export default App;






// import { useState, useEffect, useRef } from "react";
// import { GoogleGenerativeAI } from "@google/generative-ai";

// function App() {
//   const [isListening, setIsListening] = useState(false);
//   const [transcript, setTranscript] = useState("");
//   const [feedbackLoadingStatus, setFeedbackLoadingStatus] = useState(false);
//   const recognitionRef = useRef(null);
//   const [feedback,setFeedback]=useState(null);
//   const [reAttempt,setReAttempt]=useState(false);
//   const [question,setQuestion]=useState(null);
//   const [questionStatus,setQuestionStatus]=useState(true)


//   // Initialize Gemini
//   const genAI = new GoogleGenerativeAI(import.meta.env.VITE_GEMINI_API_KEY);
//   const model = genAI.getGenerativeModel({
//     model: "gemini-2.0-flash", 
//   });

//   useEffect(() => {
//     async function fetchQuestion(){
//       await getQuestion();
//     }
//     fetchQuestion();
//     const SpeechRecognition =
//       window.SpeechRecognition || window.webkitSpeechRecognition;

//     const recognition = new SpeechRecognition();
//     recognition.continuous = true;
//     recognition.interimResults = true;

//     recognition.onresult = (e) => {
//       let interimTranscript = "";

//       for (let i = e.resultIndex; i < e.results.length; i++) {
//         interimTranscript += e.results[i][0].transcript;
//       }

//       setTranscript(interimTranscript);
//     };

//     recognitionRef.current = recognition;
//   }, []);

//   const handleStopListening = async () => {
//     setIsListening(false);
//     recognitionRef.current.stop();
//     await getFeedback();
//   };

//   const handleStartListening = () => {
//     setIsListening(true);
//     setTranscript("");
//     recognitionRef.current.start();
//   };

//   const handleReAttempt=()=>{
//     setFeedback(null);
//     handleStartListening();
//   }

//   // get question
  
//    const getQuestion = async () => {
//   setQuestionStatus(true); // optional: show loading
//   setFeedback(null);
//   setTranscript('');

//   try {
//     // Prompt Gemini for a plain text question
//     const prompt = `
// You are an AI interview coach. Generate one random JavaScript interview question each time you are prompted. 
// Respond ONLY with the question, starting with name (Question :) and ending with a question mark. 
// Do NOT include greetings, explanations, examples, or any additional text. 
// Ensure the question is not repeated across responses.

// `;

//     // Call Gemini generateContent
//     const result = await model.generateContent(prompt);

//     // Get plain text from response
//     let questionText = result.response.text().trim();

//     // Remove any backticks or Markdown if accidentally included
//     questionText = questionText.replace(/```/g, "").trim();

//     // Set question in React state
//     setQuestion(questionText);
//   } catch (error) {
//     console.error("Gemini API Error:", error);
//     setQuestion("Failed to load question.");
//   } finally {
//     setQuestionStatus(false);
//   }
// };




//   //getfeedback

//   const getFeedback = async () => {
//   setFeedbackLoadingStatus(true);

//   try {
//     console.log("Analyzing feedback using Google Gemini…");

//     // Construct prompt
//     const prompt = `
// You are an interview coach.The answers you'll review are from speech-to-text transcription. Ignore minor speech recognition errors,filler words or slight grammatical issues that are common in spoke responses .You must respond with a JSON object containing exactly three fields : correctness(0-5)(if the answer is not relevent do give 0) , completeness(0-5)(if the answer is not relevent do give 0) and feedback(string) .

// Question: ${question || "unknown"}
// Answer: ${transcript}

// Respond ONLY with a valid JSON object with EXACTLY these fields, NO backticks, no markdown, no extra text:

// {
//   "correctness": <number 0-5>,
//   "completeness": <number 0-5>,
//   "feedback": "<your detailed feedback in max 150 words>"
// }
// `;

//     // Call Gemini generateContent
//     const result = await model.generateContent(prompt);

//     // Get raw text
//     const rawText = result.response.text();

//     // Clean text (remove backticks, markdown, extra whitespace)
//     const cleaned = rawText.replace(/```json/g, "")
//                            .replace(/```/g, "")
//                            .trim();

//     // Parse JSON safely
//     let feedbackJson;
//     try {
//       feedbackJson = JSON.parse(cleaned);
//       setFeedback(feedbackJson)
//     } catch (e) {
//       console.error("Failed to parse JSON:", e, cleaned);
//       feedbackJson = null;
//     }

//   } catch (error) {
//     console.error("Gemini API Error:", error);
//   } finally {
//     setFeedbackLoadingStatus(false);
//   }
// };


//   return (
//     <div>
//       <div className="w-full h-screen overflow-hidden">
//         <div className=" bg-blue-600 py-4">
//           <div className="flex items-center  gap-2 w-full text-white font-bold text-lg max-w-6xl mx-auto justify-between md:text-xl">
//             <h1>INTERVIEW GPT (Gemini)</h1>
//             <h1>Home</h1>
//           </div>
//         </div>

//         <div className={`max-w-4xl mx-auto sm:flex-col md:flex-col lg:flex-row  ${feedbackLoadingStatus || feedback ? 'flex' :'text-center' }`}>
//           {/* Question */}
//           <div className={`${feedbackLoadingStatus || feedback ? 'w-full md:w-1/2 h-screen p-5':'max-w-xl mx-auto '}`}>
//             <h1 className="text-lg  sm:text-xl md:text-xl font-semibold mt-24 md:mt-16">
//               {questionStatus ? 'Loading Question...' : question}
//             </h1>

            
//             <div className="mb-6 md:mb-6">
//                 <p className="mt-8  text-md  md:text-md font-semibold">Record your Answer</p>
//                 <p className="text-sm md:text-sm  text-neutral-700 mt-1 mb-4  md:mb-4">
//                   Try to answer the question in an accurate manner and to the point in (max 2 minutes). When you stop, Gemini will
//                   evaluate your response and give you feedback.
//                 </p>
//             </div>

//             <div className={`flex flex-wrap gap-2 items-center   ${feedbackLoadingStatus || feedback ? '' :'justify-center' }`}>
          
//               <button
//                 onClick={isListening ? handleStopListening : handleStartListening}
//                 className={`text-white px-5 py-2 text-sm md:text-base rounded-full ${
//                   isListening ? "bg-black" : "bg-blue-600" } ${feedback ? 'hidden' : ''} `}
//               >
//                 {isListening ? "Submit Answer" : "Start Answering"}
//               </button>

//                <button onClick={handleReAttempt} className={`px-4 py-2 text-sm md:text-base ${feedback ? 'bg-neutral-200 rounded-full' :'' }`}>{feedback ? 'Re Attempt Question':''}</button>
//                 <button onClick={getQuestion} className={`px-4 py-2 text-sm md:text-base ${isListening ? 'hidden' :'bg-neutral-200 border rounded-full' }`}>{isListening ? '' : 'Next Question'}</button>

//             </div>

//             <p className="text-blue-600 mt-8 text-sm  md:text-lg font-semibold">{transcript}</p>
//           </div>

//           {/* Feedback */}
//           <div className={`${feedbackLoadingStatus || feedback ? 'w-1/2 h-screen p-5 border-l border-border md:border-t-0 md:border-l  md:p-6 lg:p-10':'w-0'}`}>
            
//            {feedback && (
//             <div className="mt-24 md:mt-16">
//               <h1 className="text-xl font-semibold mb-8 underline  underline-offset-4">Feedback :</h1>
//               <p>{feedbackLoadingStatus ? "lets see how you answered" : ""}</p>
//               <div className="border p-3 rounded-lg my-2">
//                <div className="flex items-center justify-between">
//                   <h1>Correctness</h1>
//                   <p>{feedback.correctness}/5</p>
//                </div>
              
//                 <div className="flex gap-1 mt-2">
//                       {[...Array(5)].map((_,i)=>{
//                         return <div key={i} className={`h-1 flex-1 ${i<Number(feedback.correctness) ? 'bg-blue-600' : 'bg-neutral-200'}`}></div>
//                       })}
//                 </div>
//               </div>

//                <div className="border p-3 rounded-lg my-2">
//                <div className="flex items-center justify-between">
//                   <h1>Completeness</h1>
//                   <p>{feedback.completeness}/5</p>
//                </div>
              
//                 <div className="flex gap-1 mt-2">
//                       {[...Array(5)].map((_,i)=>{
//                         return <div key={i} className={`h-1 flex-1 ${i<Number(feedback.completeness) ? 'bg-blue-600' : 'bg-neutral-200'}`}></div>
//                       })}
//                 </div>
//               </div>
//               <p className="text-sm md:text-base mt-3">{feedback.feedback}</p>
//             </div>
//            )}
            
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }

// export default App;



























































































































































