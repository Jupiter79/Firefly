$(document).ready(() => {
    $.get("/api/rank", (data) => {
        if (["guest"].includes(data.rank)) location.href = "/";
        else {
            $.get("/api/embeds", (data) => {
                if (data.status == 200) {
                    var count = 1;

                    data.embeds.forEach(x => {
                        var time = new Date(x.time);
                        time = `${time.getHours()}:${time.getMinutes()}:${time.getSeconds()} / ${time.getDate()}.${time.getMonth() + 1}.${time.getFullYear()}`;

                        var sentTime = new Date(x.sent_time);
                        sentTime = `${sentTime.getHours()}:${sentTime.getMinutes()}:${sentTime.getSeconds()} / ${sentTime.getDate()}.${sentTime.getMonth() + 1}.${sentTime.getFullYear()}`;

                        $("#table").append(`<tr><th>${count}</th>
                        <td>${x.creation_key}</td>
                        <td>${x.user_id}</td>
                        <td>${x.guild_id}</td>
                        <td>${x.channel_id}</td>
                        <td>${time}</td>
                        <td>${x.sent ? "✅" : "❌"}</td>
                        <td>${x.sent ? sentTime : "/"}</td>
                        <td><a class="btn btn-primary" target="_blank" href="${`/api/embeds/${x.creation_key}/data`}">View Data</a></td></tr>`)

                        count++;
                    });
                }
            })
        }

        $("*").css("color", data.color)
    })
});