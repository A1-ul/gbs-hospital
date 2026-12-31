"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM

CORS SECURITY MIDDLEWARE

Production Hardened
CommonJS Only
====================================================
*/


let cors;


try{


    cors =
        require("cors");


}
catch(error){


    cors =
    function(){

        return function(
            req,
            res,
            next
        ){

            next();

        };

    };


}






const allowedOrigins =

process.env.CORS_ORIGIN

?

process.env.CORS_ORIGIN
.split(",")

.map(
origin=>origin.trim()
)

:

[
    "http://localhost:3000"
];






module.exports =
function corsMiddleware(){


    return cors({


        origin:function(
            origin,
            callback
        ){



            if(!origin){

                return callback(
                    null,
                    true
                );

            }



            if(
                allowedOrigins.includes(origin)
            ){

                return callback(
                    null,
                    true
                );

            }



            return callback(

                new Error(
                    "CORS origin denied"
                )

            );


        },


        credentials:true,


        methods:[

            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS"

        ],


        allowedHeaders:[
            "Content-Type",
            "Authorization",
            "Accept-Language",
            "X-Request-ID",
            "X-Idempotency-Key",
            "Idempotency-Key",
            "X-GBS-Health-Probe",
            "X-GBS-Country",
            "X-Tenant-Id",
            "X-Hospital-Id",
            "X-Emergency-Override",
            "X-Emergency-Reason",
            "X-Device-Fingerprint",
            "X-Developer-MFA-Code"
        ],

        exposedHeaders:[
            "X-Request-ID",
            "X-Idempotency-Replayed",
            "X-Demo-Mode",
            "X-Demo-Entries-Used",
            "X-Demo-Entries-Limit",
            "X-Demo-Entries-Remaining"
        ]



    });


};