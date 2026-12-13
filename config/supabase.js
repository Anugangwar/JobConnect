
const { createClient } = require("@supabase/supabase-js");

// Create the Supabase client only when it is needed.
// This also allows Jest tests to run without Supabase credentials.
let supabase = null;

const getSupabase = () => {
    if (supabase) {
        return supabase;
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !supabaseSecretKey) {
        throw new Error(
            "Supabase configuration is missing. Check SUPABASE_URL and SUPABASE_SECRET_KEY."
        );
    }

    supabase = createClient(
        supabaseUrl,
        supabaseSecretKey,
        {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        }
    );

    return supabase;
};

const getBucketName = () => {
    return process.env.SUPABASE_BUCKET || "jobconnect-uploads";
};

module.exports = {
    getSupabase,
    getBucketName
};
