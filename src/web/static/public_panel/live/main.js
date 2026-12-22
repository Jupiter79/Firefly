let getCookie = (name) => {
    var match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
    if (match) return match[2];
}

let updateCount = () => {
    var id = 1;
    $(".footerEl", "#footerWr>#footer").each((index, element) => {
        var count = $(`.list-group-item[data-type=${id}]`).length;
        $(element).find(".color>#count").text(count);
        id++;
    })
}

let copyHigh = (id) => {
    var link = location.protocol + '//' + location.host + location.pathname + `?h=${id}`;

    navigator.clipboard.writeText(link).then(function () {
        alert("Successfully copied the link!")
    }, function (err) {
        alert(err);
    });
}

const urlSearchParams = new URLSearchParams(window.location.search);
const params = Object.fromEntries(urlSearchParams.entries());

$(document).ready(() => {
    var guildCount = 0;

    var types = [["Command", "#00C400"], ["Custom command", "#00B5C4"], ["Private message", "#FFAE00"], ["Command (no perms)", "#FF4747"], ["Vote", '#7F4DFF'], ["Server", "#343a40"]]
    types.forEach(type => {
        $("#footer").append(`<div class='footerEl'><div class='color' style='background-color:${type[1]}'><div id="count"></div></div><span class='colorName'>${type[0]}</span></div>`)
    })

    var socket = io.connect(":443", {
        query: `session_id=${getCookie("session_id")}`
    });

    var sum = 0;

    socket.on("connect", () => {
        console.log("Connected!")
        $("#message").text("");
        $("#footerLive").css("visibility", "initial");
        $("#content, #footerWr").css("filter", "none");
    })

    socket.on("disconnect", (reason) => {
        if (reason == "io server disconnect") return window.location.reload();
        $("#message").html("Connection lost!<br>Trying to reconnect...")
        $("#content").empty();
        $("#content, #footerWr").css("filter", "blur(10px)");
        $("#footerWr>#footerLive").css("visibility", "hidden");

        document.title = `Firefly Panel | LiveLog`;
        sum = 0;
    })

    socket.on("connect_error", () => {
        $("#message").html("Can't connect!<br>Trying to connect...")

        document.title = `Firefly Panel | LiveLog`;
        sum = 0;
    })

    socket.on("newLog", (msg) => {
        var atBottom = $("#content").scrollTop() + $("#content").innerHeight() >= $("#content")[0].scrollHeight;

        sum += msg.count;
        document.title = `Firefly Panel | LiveLog (${sum})`;

        if (msg.guildCount != null) {
            guildCount = msg.guildCount;
            $("#footerWr>#footerLive>#text").html(`<span id='liveFrom'>LIVE from </span>${guildCount} servers (<span id='h24'>+${msg.h24}</span> today)`);
        }

        if (msg.count == 1 && msg.commands[0].code == 6) {
            var increaseDecrease = msg.commands[0].msg.startsWith("(+)") ? 1 : -1;
            guildCount += increaseDecrease;

            $("#footerWr>#footerLive>#text").html(`<span id='liveFrom'>LIVE from </span>${guildCount} servers (<span id='h24'>+${msg.h24}</span> today)`)
        }

        msg.commands.forEach(cmd => {
            var date = new Date(cmd.timestamp);
            date = `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}:${date.getSeconds().toString().padStart(2, "0")} / ${date.getDate().toString().padStart(2, "0")}.${(date.getMonth() + 1).toString().padStart(2, "0")}.${date.getFullYear()}`;
            var color = types[cmd.code - 1][1];

            $("#content").append(`<div class='list-group-item' data-id="${cmd.id}" data-type='${cmd.code}' style='background-color:${color}'>
            <span class='text'></span><span class='date'>${date}</span>
            <button class="btn btn-primary copyHigh" title="Copy link to this entry" onclick="copyHigh('${cmd.id}')">C</button>
            </div>`)

            $(`#content .list-group-item[data-id="${cmd.id}"] .text`).text(cmd.msg);
        })

        if (msg.commands.length > 1) {
            if (params.h && !isNaN(params.h)) {
                var el = $(`.list-group-item[data-id=${params.h}]`);

                if (el.length > 0) {
                    el[0].scrollIntoView({ behavior: "smooth" });

                    el.addClass("highlight");
                } else $("#content").animate({ scrollTop: $("#content")[0].scrollHeight }, 1000);
            } else $("#content").animate({ scrollTop: $("#content")[0].scrollHeight }, 1000);
        } else if (atBottom) {
            $("#content").scrollTop($("#content")[0].scrollHeight);
        }

        updateCount();
    })

    $("#loadAll").click(() => {
        $("#content").empty();
        sum = 0;

        socket.emit("loadAll");
    })
})