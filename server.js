
const mongoose = require("mongoose");
// const dotenv = require("dotenv");
const app = require("./app");

// Load environment variables
// dotenv.config();

// Validate required environment variables
if (!process.env.MONGO_URI) {
    console.error("Error: MONGO_URI is not configured.");
    process.exit(1);
}

const PORT = process.env.PORT || 8080;

const startServer = async () => {
    try {
        // Connect to MongoDB before starting the server
        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB connected successfully!");

        // Start Express server
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

// Handle unexpected MongoDB errors after connection
mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", error.message);
});

startServer();
